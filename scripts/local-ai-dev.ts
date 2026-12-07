import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { homedir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pathToFileURL } from "node:url";
import { parseEnv } from "node:util";
import next from "next";
import { generateLocalArtwork } from "./local-ai-generation";
import { createLocalAiHandler } from "./local-ai-access";
import { isLocalWindowsOwner } from "./local-ai-windows-owner";
import { createLocalPayments } from "./local-payments";

const hostname = "127.0.0.1";
const port = 4317;
const origin = `http://${hostname}:${port}`;
const authority = new URL(origin).host;

async function readLocalKey() {
  let fileKey: string | undefined;
  try {
    fileKey = parseEnv(await readFile(".dev.vars", "utf8")).OPENAI_API_KEY;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  const key = fileKey?.trim() || process.env.OPENAI_API_KEY?.trim();
  if (!key || /^(?:sk[-_])?your(?:[-_]|$)/i.test(key)) throw new Error("Set OPENAI_API_KEY in .dev.vars before starting the local AI studio.");
  return key;
}

function webRequest(req: IncomingMessage) {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (Array.isArray(value)) value.forEach(entry => headers.append(name, entry));
    else if (value !== undefined) headers.set(name, value);
  }
  const init: RequestInit & { duplex?: "half" } = { method: req.method, headers };
  if (req.method === "POST") {
    init.body = Readable.toWeb(req) as ReadableStream<Uint8Array>;
    init.duplex = "half";
  }
  return new Request(origin + req.url, init);
}

async function sendResponse(res: ServerResponse, response: Response) {
  res.writeHead(response.status, { ...Object.fromEntries(response.headers), ...(response.headers.getSetCookie().length ? { "set-cookie": response.headers.getSetCookie() } : {}) });
  res.end(Buffer.from(await response.arrayBuffer()));
}

async function start() {
  process.env.NEXT_PUBLIC_GUITARCANVAS_LOCAL_AI = "1";
  const apiKey = await readLocalKey();
  const payments = await createLocalPayments();
  const token = randomBytes(32).toString("base64url");
  const localApi = createLocalAiHandler({
    origin, launchToken: token, sessionToken: randomBytes(32).toString("base64url"),
    generate: body => generateLocalArtwork(body, apiKey),
  });
  const app = next({ dev: true, hostname, port });
  await app.prepare();
  const render = app.getRequestHandler();
  const upgrade = app.getUpgradeHandler();
  const server = createServer(async (req, res) => {
    try {
      if (req.headers.host !== authority || req.socket.remoteAddress !== hostname) {
        res.writeHead(403).end();
        return;
      }
      const pathname = new URL(origin + req.url).pathname;
      res.setHeader("X-Frame-Options", "DENY");
      res.setHeader("Content-Security-Policy", "frame-ancestors 'none'");
      if (pathname.startsWith("/api/payments/") || pathname.startsWith("/api/auth/")) {
        await sendResponse(res, await payments.fetch(webRequest(req)));
      } else if (pathname.startsWith("/api/local-ai/")) {
        // The owner's form is tiny. Reject streaming and oversized unlock bodies before reading.
        if (pathname === "/api/local-ai/unlock" && (!req.headers["content-length"] || Number(req.headers["content-length"]) > 1024)) {
          res.writeHead(400).end();
          return;
        }
        await sendResponse(res, await localApi(webRequest(req), () => isLocalWindowsOwner(req.socket)));
      } else if (pathname === "/api/ai/session" && req.method === "GET") {
        res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" })
          .end(JSON.stringify({ enabled: false, session: null }));
      } else {
        await render(req, res);
      }
    } catch {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    }
  });
  server.on("upgrade", (req, socket, head) => {
    if (req.headers.host === authority && req.headers.origin === origin && req.socket.remoteAddress === hostname) {
      void upgrade(req, socket, head);
    } else {
      socket.destroy();
    }
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, hostname, resolve);
  });

  // Kept in the OS user's profile, outside both the Next project and public assets.
  const ownerDir = join(homedir(), ".guitarcanvas", "local-ai");
  await mkdir(ownerDir, { recursive: true, mode: 0o700 });
  const launcher = join(ownerDir, "open.html");
  await writeFile(launcher, `<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="referrer" content="no-referrer"><title>GuitarCanvas 本地测试</title>
<form method="post" action="${origin}/api/local-ai/unlock">
<input type="hidden" name="token" value="${token}"><button>进入本地 AI 设计页</button></form>
<script>document.forms[0].submit()</script></html>`, { mode: 0o600 });
  console.log(`本地 AI 设计页 ${origin}/\n备用授权入口 ${pathToFileURL(launcher).href}\nCtrl+C 停止本地服务。`);
}

start().catch(error => {
  console.error(error instanceof Error ? error.message : "Could not start the local AI studio.");
  process.exit(1);
});
