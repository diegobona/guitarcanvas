import { artwork, assertSameOrigin, createSession, generate, getSession, HttpError, isEnabled, json, type AiEnv } from "../../../lib/ai/server";

export const onRequest: PagesFunction<AiEnv> = async ({ request, env }) => {
  try {
    const path = new URL(request.url).pathname.replace(/\/$/, "");
    if (request.method === "GET" && path === "/api/ai/session") return await getSession(request, env);
    if (request.method === "GET" && path.startsWith("/api/ai/artwork/") && env.AI_DB && env.AI_IMAGES) return await artwork(request, env, path.slice("/api/ai/artwork/".length));
    if (!isEnabled(env)) throw new HttpError(503, "UNAVAILABLE", "AI design is not available right now. Please use the free finish preview.");
    if (request.method !== "POST") return json({ error: "METHOD", message: "Method not allowed." }, 405, { Allow: "GET, POST" });
    assertSameOrigin(request);
    if (path === "/api/ai/session") return await createSession(request, env);
    if (path === "/api/ai/generate") return await generate(request, env, false);
    if (path === "/api/ai/revise") return await generate(request, env, true);
    return json({ error: "NOT_FOUND", message: "Not found." }, 404);
  } catch (error) {
    if (error instanceof HttpError) return json({ error: error.code, message: error.message }, error.status);
    console.error(JSON.stringify({ event: "ai_request_failed" }));
    return json({ error: "UNAVAILABLE", message: "AI design is temporarily unavailable. Please try again later." }, 503);
  }
};
