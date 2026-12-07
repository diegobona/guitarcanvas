"use client";

import { LoaderCircle, Sparkles } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { DesignStyle } from "@/lib/ai/contracts";
import { designPackImageCount, designPackPrice } from "@/lib/ai/offer";
import { confirmPayment, generatePaidDesign, openCheckout, openGoogleLogin, PaymentError, prepareGuest, readPaymentStatus } from "@/lib/payments/client";
import type { PaidAccount, PaidDesign, PaymentStatus } from "@/lib/payments/contracts";
import styles from "./paid-design.module.css";

type Props = {
  prompt: string; style: DesignStyle; referenceDataUrl?: string; disabled: boolean;
  onSelected: (design: PaidDesign) => void; onBusyChange: (busy: boolean) => void; onUnavailable: () => void;
};
export function PaidDesignControls({ prompt, style, referenceDataUrl, disabled, onSelected, onBusyChange, onUnavailable }: Props) {
  const [status, setStatus] = useState<PaymentStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [refine, setRefine] = useState(false);
  const [pendingPayment, setPendingPayment] = useState<string | null>(null);
  const mounted = useRef(false);
  const selected = useRef<string | null>(null);
  const checkoutKey = useRef<string | null>(null);
  const actionLock = useRef(false);
  const hasAccount = Boolean(status?.account);
  const needsLogin = Boolean(status?.authRequired && !status.user);
  const hasAccess = Boolean(status?.account && (status.account.total || status.account.refunded || status.account.designs.length));
  const complete = status?.account?.designs.filter(d => d.status === "complete") ?? [];

  const acceptAccount = useCallback((account: PaidAccount | null) => {
    if (!mounted.current) return;
    setStatus(old => old ? { ...old, account } : { enabled: false, livemode: true, account });
    const latest = account?.designs.find(d => d.status === "complete");
    if (latest && !selected.current) {
      selected.current = latest.id; setSelectedId(latest.id); onSelected(latest);
    }
  }, [onSelected]);
  const refresh = useCallback(async () => {
    const next = await readPaymentStatus();
    if (mounted.current) { setStatus(next); acceptAccount(next.account); }
  }, [acceptAccount]);

  useEffect(() => {
    mounted.current = true;
    void (async () => {
      try {
        await refresh();
        const url = new URL(window.location.href);
        if (url.searchParams.get("signin") === "failed") setError("Google sign-in did not finish. Please try again.");
        if (url.searchParams.has("signin")) { url.searchParams.delete("signin"); window.history.replaceState(null, "", url); }
        const sessionId = url.searchParams.get("session_id");
        if (url.searchParams.get("checkout") === "success" && sessionId) {
          if (mounted.current) setMessage("Confirming your payment…");
          const result = await confirmPayment(sessionId);
          acceptAccount(result.account);
          if (mounted.current) { setMessage(result.refunded ? "This purchase has been refunded. Its unused credits are no longer available." : result.paid ? "Payment confirmed. You can now generate your designs." : "Payment is still processing. Your images unlock once it succeeds."); setPendingPayment(result.paid || result.refunded ? null : sessionId); }
          if (result.paid || result.refunded) {
            url.searchParams.delete("checkout"); url.searchParams.delete("session_id");
            window.history.replaceState(null, "", url);
          }
        } else if (url.searchParams.get("checkout") === "cancelled" && mounted.current) {
          setMessage("Checkout cancelled. You can purchase when you are ready.");
          url.searchParams.delete("checkout"); window.history.replaceState(null, "", url);
        }
      } catch (failure) { if (mounted.current) setError(failure instanceof Error ? failure.message : "Could not load your design pack."); }
    })();
    return () => { mounted.current = false; };
  }, [refresh, acceptAccount]);

  useEffect(() => {
    if (!status?.account?.reserved) return;
    const timer = window.setInterval(() => void refresh().catch(() => {}), 4_000);
    return () => window.clearInterval(timer);
  }, [status?.account?.reserved, refresh]);

  useEffect(() => {
    if (!hasAccount) return;
    const update = () => { if (document.visibilityState === "visible") void refresh().catch(() => {}); };
    const timer = window.setInterval(update, 15_000);
    window.addEventListener("focus", update);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", update); };
  }, [hasAccount, refresh]);

  useEffect(() => {
    if (!pendingPayment) return;
    let checking = false;
    const timer = window.setInterval(() => {
      if (checking) return;
      checking = true;
      void confirmPayment(pendingPayment).then(result => {
        if (!mounted.current) return;
        acceptAccount(result.account);
        if (result.paid || result.refunded) {
          setPendingPayment(null); setMessage(result.refunded ? "This purchase has been refunded. Its unused credits are no longer available." : "Payment confirmed. You can now generate your designs.");
          const url = new URL(window.location.href);
          url.searchParams.delete("checkout"); url.searchParams.delete("session_id");
          window.history.replaceState(null, "", url);
        }
      }).catch(() => {}).finally(() => { checking = false; });
    }, 6_000);
    return () => window.clearInterval(timer);
  }, [pendingPayment, acceptAccount]);

  async function purchase() {
    if (actionLock.current) return;
    if (!status?.enabled) { onUnavailable(); return; }
    actionLock.current = true; setBusy(true); setError("");
    try {
      if (needsLogin) {
        const login = await openGoogleLogin();
        const url = new URL(login.url);
        if (url.protocol !== "https:" || url.hostname !== "accounts.google.com") throw new Error("Unexpected sign-in address.");
        window.location.assign(url.href);
        return;
      }
      await prepareGuest();
      checkoutKey.current ??= crypto.randomUUID();
      const checkout = await openCheckout(checkoutKey.current);
      if (checkout.paid) { checkoutKey.current = null; await refresh(); return; }
      const url = new URL(checkout.url ?? "");
      if (url.protocol !== "https:" || url.hostname !== "checkout.stripe.com") throw new Error("Unexpected checkout address.");
      window.location.assign(url.href);
    } catch (failure) {
      if (failure instanceof PaymentError && failure.code === "CHECKOUT_EXPIRED") checkoutKey.current = null;
      setError(failure instanceof Error ? failure.message : "Could not open checkout.");
    } finally { actionLock.current = false; setBusy(false); }
  }
  async function generate() {
    if (actionLock.current || !status?.account?.remaining || status.account.reserved) return;
    if (prompt.trim().length < 3) { setError("Describe your design in the AI prompt first."); return; }
    actionLock.current = true; setBusy(true); onBusyChange(true); setError(""); setMessage("");
    try {
      const sourceId = refine ? selected.current ?? undefined : undefined;
      setMessage("Generating your design…");
      const result = await generatePaidDesign({ requestId: crypto.randomUUID(), prompt, style, referenceDataUrl, sourceId });
      acceptAccount(result.account);
      if (result.design.status === "failed") throw new Error(result.design.error ?? "This image failed. No generation was charged.");
      if (result.design.status !== "complete") { setMessage("Your image is still generating. It will appear here when ready."); return; }
      selected.current = result.design.id; setSelectedId(result.design.id); onSelected(result.design);
      setMessage("Your design is ready. Choose a saved image to compare or download it.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not generate this image.");
      setMessage("");
    } finally {
      await refresh().catch(() => {});
      actionLock.current = false; setBusy(false); onBusyChange(false);
    }
  }

  return <div className={styles.controls}>
    {hasAccess ? <>
      <div className={styles.balance}><strong>{status!.account!.remaining} images remaining</strong><span>{status!.account!.reserved ? `${status!.account!.reserved} generating` : `${status!.account!.total} purchased`}</span></div>
      {status!.account!.refunded && <p className={styles.note}>Your balance reflects refunds. Previously generated designs are still available.</p>}
      {status!.account!.remaining > 0 ? <button className={styles.primary} type="button" disabled={disabled || busy || Boolean(status!.account!.reserved)} onClick={() => void generate()}>
        {busy || status!.account!.reserved ? <LoaderCircle size={18} className={styles.spin} aria-hidden /> : <Sparkles size={18} aria-hidden />}
        {busy || status!.account!.reserved ? "Generating…" : refine ? "Refine selected design · 1 credit" : "Generate 1 image · 1 credit"}
      </button> : <button className={styles.primary} disabled={disabled || busy} onClick={() => void purchase()}>Get 6 more images · {designPackPrice}</button>}
      {complete.length > 0 && <>
        <div className={styles.thumbnails} aria-label="Your paid designs">{complete.map((design, i) => <button type="button" key={design.id} aria-label={`View saved design ${complete.length - i}`} aria-pressed={selectedId === design.id} disabled={busy} onClick={() => { selected.current = design.id; setSelectedId(design.id); onSelected(design); }}><img src={design.previewUrl ?? design.imageUrl} alt={`Saved artwork ${complete.length - i}`} /></button>)}</div>
        <label className={styles.refine}><input type="checkbox" checked={refine} disabled={busy} onChange={e => setRefine(e.target.checked)} />Refine the selected image</label>
        {refine && <p className={styles.note}>Describe your changes in the AI prompt. Uses 1 image.</p>}
      </>}
    </> : <>
      <button className={styles.primary} disabled={disabled || busy || !status} onClick={() => void purchase()}>{!status || busy ? <LoaderCircle className={styles.spin} size={18} aria-hidden /> : <Sparkles size={18} aria-hidden />}{!status ? "Loading…" : busy ? "Opening…" : needsLogin ? "Continue with Google" : "Generate with AI"}</button>
      <p className={styles.note}>{designPackPrice} · {designPackImageCount} AI images · One-time purchase</p>
      {status && (status.enabled ? <p className={styles.note}>{needsLogin ? "Sign in to purchase and save your designs." : "Purchase first, then generate. Stripe securely handles payment."}</p> : <p className={styles.note}>Checkout is temporarily unavailable. Please refresh or try again shortly.</p>)}
    </>}
    {message && <p className={styles.note} role="status">{message}</p>}
    {error && <p className={styles.error} role="alert">{error} <button type="button" onClick={() => void refresh().then(() => setError("")).catch(e => setError(e.message))}>Refresh status</button></p>}
  </div>;
}
