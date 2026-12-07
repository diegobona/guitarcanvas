import { designStyles } from "../lib/ai/contracts";
import { buildArtworkPrompt } from "../lib/ai/prompts";
import { generateArtwork, ProviderError, type ArtworkResult } from "../lib/ai/provider";
import { HttpError, parseReference } from "../lib/ai/server";

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Generates one original for the local studio using the same gateway and prompt as a first concept. */
export async function generateLocalArtwork(
  body: unknown,
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ArtworkResult> {
  if (!isObject(body)) throw new HttpError(400, "INVALID_JSON", "Send a design description and style.");
  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (prompt.length < 10 || prompt.length > 1200) {
    throw new HttpError(400, "INVALID_TEXT", "Describe your pattern in 10 to 1200 characters.");
  }
  const style = designStyles.find(option => option.id === body.style);
  if (!style) throw new HttpError(400, "STYLE", "Choose a design style.");
  const reference = parseReference(body.referenceDataUrl);

  try {
    return await generateArtwork({
      baseUrl: "https://api.tu-zi.com/v1",
      apiKey,
      prompt: buildArtworkPrompt(prompt, style.id, 0),
      reference: reference && { mimeType: reference.mimeType, data: Buffer.from(reference.bytes).toString("base64") },
    }, fetchImpl);
  } catch (error) {
    const code = error instanceof ProviderError ? error.code : "UPSTREAM_ERROR";
    switch (code) {
      case "NOT_CONFIGURED":
        throw new HttpError(503, code, "Set OPENAI_API_KEY for the local studio and restart it.");
      case "BLOCKED":
        throw new HttpError(422, code, "The image provider declined this design. Try a different prompt or reference.");
      case "TIMEOUT":
        throw new HttpError(504, code, "The image provider did not finish in time.");
      default:
        throw new HttpError(502, code, "The image provider could not return artwork. Check your local API key and provider account.");
    }
  }
}
