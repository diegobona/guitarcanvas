import type { DesignStyle } from "../ai/contracts";

export type PaidDesign = {
  id: string; prompt: string; style: DesignStyle; status: "pending" | "complete" | "failed";
  createdAt: number; sourceId?: string; error?: string; imageUrl?: string; previewUrl?: string;
};
export type PaidAccount = { total: number; remaining: number; reserved: number; refunded?: boolean; designs: PaidDesign[] };
export type PaymentStatus = { enabled: boolean; livemode: boolean; authRequired?: boolean; user?: { email: string } | null; account: PaidAccount | null };
