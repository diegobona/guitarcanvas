import { timingSafeEqual } from "node:crypto";
import type { ArtworkResult } from "../lib/ai/provider";
import { HttpError, assertSameOrigin, json, readJson } from "../lib/ai/server";

type LocalAccess = {
  origin: string;
  launchToken: string;
  sessionToken: string;
  generate: (body: unknown) => Promise<ArtworkResult>;
};

function matches(value: string | null | undefined, secret: string) {
  if (!value || !secret || value.length !== secret.length) return false;
  const bytes = Buffer.from(value);
  const expected = Buffer.from(secret);
  return bytes.length === expected.length && timingSafeEqual(bytes, expected);
}

export function createLocalAiHandler({ origin, launchToken, sessionToken, generate }: LocalAccess) {
  let busy = false;
  const ownerCookie = `gc_local_ai=${sessionToken}; Path=/api/local-ai; HttpOnly; SameSite=Strict`;
  return async (request: Request, verifyOwner?: () => Promise<boolean>): Promise<Response> => {
    const url = new URL(request.url);
    const forbidden = () => json({ message: "请从这台电脑的专用测试入口打开设计页。" }, 403);
    if (url.origin !== origin || request.headers.get("host") !== url.host) return forbidden();
    try {
      if (url.pathname === "/api/local-ai/unlock" && request.method === "POST") {
        // The owner's launch file submits a top-level form from a file: URL.
        const source = request.headers.get("origin");
        if (source !== "null" && source !== origin) return forbidden();
        if (request.headers.get("content-type")?.split(";")[0] !== "application/x-www-form-urlencoded") return forbidden();
        const form = new URLSearchParams(await request.text());
        if (!matches(form.get("token"), launchToken)) return forbidden();
        return new Response(null, { status: 303, headers: {
          Location: "/",
          "Set-Cookie": ownerCookie,
          "Cache-Control": "no-store", "Referrer-Policy": "no-referrer",
        } });
      }

      const cookie = request.headers.get("cookie")?.split(";").map(pair => pair.trim())
        .find(pair => pair.startsWith("gc_local_ai="))?.slice("gc_local_ai=".length);
      const authorized = matches(cookie, sessionToken);
      if (url.pathname === "/api/local-ai/pair" && request.method === "POST") {
        assertSameOrigin(request);
        if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
          return json({ message: "Please send a JSON request." }, 415);
        }
        if (authorized) return json({ enabled: true });
        if (!verifyOwner || !await verifyOwner()) return forbidden();
        return json({ enabled: true }, 200, { "Set-Cookie": ownerCookie });
      }
      if (!authorized) return forbidden();
      if (url.pathname === "/api/local-ai/status" && request.method === "GET") return json({ enabled: true });
      if (url.pathname !== "/api/local-ai/generate" || request.method !== "POST") return json({ message: "Not found." }, 404);
      assertSameOrigin(request);
      if (busy) return json({ message: "已有一张图片正在生成，请等它完成。" }, 429);
      busy = true;
      try {
        const artwork = await generate(await readJson(request));
        return new Response(Buffer.from(artwork.bytes), { headers: {
          "Content-Type": artwork.mimeType, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
        } });
      } finally {
        busy = false;
      }
    } catch (error) {
      if (error instanceof HttpError) return json({ message: error.message }, error.status);
      return json({ message: "本地生图服务未能完成请求。" }, 500);
    }
  };
}
