import type { PaymentStatus, PaidAccount, PaidDesign } from "./contracts";
import type { DesignStyle } from "../ai/contracts";
import type { DesignPackId } from "../ai/offer";

export class PaymentError extends Error {
  constructor(message: string, public code: string) { super(message); }
}

async function request<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api/payments/${path}`, {
    method: body === undefined ? "GET" : "POST", credentials: "same-origin", cache: "no-store",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(path === "generate" ? 210_000 : 45_000),
  });
  if (!response.headers.get("content-type")?.includes("application/json")) throw new Error("Payments are not available on this server yet.");
  const value = await response.json();
  if (!response.ok) {
    const details = value && typeof value === "object" ? value : {};
    throw new PaymentError("message" in details && typeof details.message === "string" ? details.message : "Please try again.", "error" in details && typeof details.error === "string" ? details.error : "UNAVAILABLE");
  }
  return value as T;
}
export const readPaymentStatus = () => request<PaymentStatus>("status");
export const openGoogleLogin = () => request<{ url: string }>("login", { returnPath: window.location.pathname });
export const prepareGuest = () => request("guest", {});
export const openCheckout = (requestId: string, packId: DesignPackId) => request<{ url?: string; paid?: boolean }>("checkout", { requestId, packId, returnPath: window.location.pathname });
export const confirmPayment = (sessionId: string) => request<{ paid: boolean; failed: boolean; refunded: boolean; account: PaidAccount }>("confirm", { sessionId });
export const generatePaidDesign = (body: { requestId: string; prompt: string; style: DesignStyle; referenceDataUrl?: string; sourceId?: string }) => request<{ design: PaidDesign; account: PaidAccount }>("generate", body);
