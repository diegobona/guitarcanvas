"use client";

import { LoaderCircle, Sparkles } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { DesignStyle } from "@/lib/ai/contracts";
import { designPackPrice, designPacks, savingsPercent, type DesignPackId } from "@/lib/ai/offer";
import { confirmPayment, generatePaidDesign, openCheckout, openGoogleLogin, PaymentError, prepareGuest, readPaymentStatus } from "@/lib/payments/client";
import type { PaidAccount, PaidDesign, PaymentStatus } from "@/lib/payments/contracts";
import { ImagePackDialog } from "./ImagePackDialog";
import styles from "./paid-design.module.css";

const savings = `Save up to ${Math.max(...designPacks.map(savingsPercent))}%`;
const signInIntent = "guitarcanvas:choose-pack";

type Props = {
  prompt: string; style: DesignStyle; referenceDataUrl?: string; disabled: boolean;
  onSelected: (design: PaidDesign) => void; onBusyChange: (busy: boolean) => void;
};
export function PaidDesignControls({ prompt, style, referenceDataUrl, disabled, onSelected, onBusyChange }: Props) {
  const [status, setStatus] = useState<PaymentStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [refine, setRefine] = useState(false);
  const [pendingPayment, setPendingPayment] = useState<string | null>(null);
  const mounted = useRef(false);
  const selected = useRef<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const checkoutKeys = useRef<Partial<Record<DesignPackId, string>>>({});
  const [opening, setOpening] = useState<DesignPackId | null>(null);
  const [checkoutError, setCheckoutError] = useState("");
  const actionLock = useRef(false);
  const hasAccount = Boolean(status?.account);
  const needsLogin = Boolean(status?.authRequired && !status.user);
  const cannotBuy = disabled || busy || !status || Boolean(opening || pendingPayment);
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
    return next;
  }, [acceptAccount]);

  useEffect(() => {
    mounted.current = true;
    void (async () => {
      try {
        const next = await refresh();
        if (!mounted.current) return;
        const url = new URL(window.location.href);
        if (url.searchParams.get("signin") === "failed") setError("Google sign-in did not finish. Please try again.");
        if (url.searchParams.has("signin")) {
          // Only continue a purchase initiated here, not an ordinary account sign-in.
          try {
            const until = Number(sessionStorage.getItem(signInIntent));
            sessionStorage.removeItem(signInIntent);
            if (until > Date.now() && url.searchParams.get("signin") === "success" && next.user && !next.account?.remaining) {
              dialog.current?.showModal();
            }
          } catch { /* The purchase button also works with browser storage disabled. */ }
          url.searchParams.delete("signin"); window.history.replaceState(null, "", url);
        }
        const sessionId = url.searchParams.get("session_id");
        if (url.searchParams.get("checkout") === "success" && sessionId) {
          setMessage("Confirming your payment…");
          setPendingPayment(sessionId);
        } else if (url.searchParams.get("checkout") === "cancelled" && mounted.current) {
          setMessage("Checkout cancelled. You can purchase when you are ready.");
          url.searchParams.delete("checkout"); window.history.replaceState(null, "", url);
        }
      } catch (failure) { if (mounted.current) setError(failure instanceof Error ? failure.message : "Could not load your design pack."); }
    })();
    return () => { mounted.current = false; };
  }, [refresh]);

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
    let stopped = false;
    let timer: number;
    async function check(sessionId: string) {
      try {
        const result = await confirmPayment(sessionId);
        if (stopped) return;
        acceptAccount(result.account);
        if (result.paid || result.refunded || result.failed) {
          setPendingPayment(null);
          setMessage(result.failed ? "Payment did not complete. You can choose a pack and try again." :
            result.refunded ? "This purchase has been refunded. Its unused credits are no longer available." :
              "Payment confirmed. You can now generate your designs.");
          const url = new URL(window.location.href);
          url.searchParams.delete("checkout"); url.searchParams.delete("session_id");
          window.history.replaceState(null, "", url);
          return;
        }
        setMessage("Payment is still processing. Your images unlock once it succeeds.");
      } catch (failure) {
        if (stopped) return;
        if (failure instanceof PaymentError && ["AUTH_REQUIRED", "CHECKOUT", "ORDER", "PAYMENT_MISMATCH"].includes(failure.code)) {
          setPendingPayment(null); setMessage(""); setError(failure.message);
          return;
        }
        setMessage("Waiting for payment confirmation. We’ll check again automatically.");
      }
      timer = window.setTimeout(() => void check(sessionId), 6_000);
    }
    void check(pendingPayment);
    return () => { stopped = true; window.clearTimeout(timer); };
  }, [pendingPayment, acceptAccount]);

  async function showPacks() {
    if (actionLock.current || cannotBuy) return;
    setCheckoutError(""); setError(""); setMessage("");
    if (!needsLogin || !status?.enabled) {
      dialog.current?.showModal();
      return;
    }
    actionLock.current = true; setBusy(true);
    try {
      const login = await openGoogleLogin();
      const url = new URL(login.url);
      if (url.protocol !== "https:" || url.hostname !== "accounts.google.com") throw new Error("Unexpected sign-in address.");
      try { sessionStorage.setItem(signInIntent, String(Date.now() + 600_000)); } catch { /* optional */ }
      window.location.assign(url.href);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not start sign-in.");
    } finally { actionLock.current = false; setBusy(false); }
  }

  async function purchase(packId: DesignPackId) {
    if (actionLock.current || cannotBuy || !status?.enabled || needsLogin) return;
    actionLock.current = true; setOpening(packId); setCheckoutError("");
    try {
      if (!hasAccount) await prepareGuest();
      const key = checkoutKeys.current[packId] ??= crypto.randomUUID();
      const checkout = await openCheckout(key, packId);
      if (checkout.paid) {
        delete checkoutKeys.current[packId];
        await refresh();
        dialog.current?.close();
        return;
      }
      if (!dialog.current?.open) return;
      const url = new URL(checkout.url ?? "");
      if (url.protocol !== "https:" || url.hostname !== "checkout.stripe.com") throw new Error("Unexpected checkout address.");
      window.location.assign(url.href);
    } catch (failure) {
      if (failure instanceof PaymentError && ["CHECKOUT_EXPIRED", "REQUEST_CONFLICT"].includes(failure.code)) delete checkoutKeys.current[packId];
      if (failure instanceof PaymentError && failure.code === "AUTH_REQUIRED") {
        dialog.current?.close();
        await refresh().catch(() => {});
        setError("Please sign in again to purchase an image pack.");
      } else setCheckoutError(failure instanceof Error ? failure.message : "Could not open checkout. Please try again.");
    } finally { actionLock.current = false; setOpening(null); }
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

  const account = status?.account;
  const buyButton = <button className={styles.primary} type="button" disabled={cannotBuy}
    aria-haspopup={needsLogin ? undefined : "dialog"} onClick={() => void showPacks()}>
    {(!status || busy || pendingPayment) && <LoaderCircle size={18} className={styles.spin} aria-hidden />}
    {!status ? "Loading…" : busy ? "Opening…" : pendingPayment ? "Confirming payment…" :
      needsLogin ? "Continue with Google" : `${hasAccess ? "Get more images" : "Get AI images"} · From ${designPackPrice}`}
  </button>;
  return <div className={styles.controls}>
    <ImagePackDialog dialog={dialog} opening={opening} disabled={cannotBuy || !status?.enabled || needsLogin}
      error={!status?.enabled ? "Checkout is temporarily unavailable. Please try again later." : checkoutError}
      onBuy={id => void purchase(id)} />
    {hasAccess && account ? <>
      <div className={styles.balance}>
        <strong>{account.remaining} {account.remaining === 1 ? "image" : "images"} remaining</strong>
        {account.reserved ? <span>{account.reserved} generating</span> : account.remaining > 0 ?
          <button className={styles.more} type="button" aria-haspopup="dialog" disabled={cannotBuy} onClick={() => void showPacks()}>+ Get more</button>
          : <span className={styles.savings}>{savings}</span>}
      </div>
      {account.refunded && <p className={styles.note}>Balance adjusted for refunds. Your saved designs are still available.</p>}
      {account.remaining > 0 || account.reserved ? <button className={styles.primary} type="button" disabled={disabled || busy || Boolean(opening || account.reserved)} onClick={() => void generate()}>
        {busy || account.reserved ? <LoaderCircle size={18} className={styles.spin} aria-hidden /> : <Sparkles size={18} aria-hidden />}
        {busy || account.reserved ? "Generating…" : refine ? "Refine selected design · 1 credit" : "Generate 1 image · 1 credit"}
      </button> : buyButton}
      {complete.length > 0 && <>
        <div className={styles.thumbnails} aria-label="Your paid designs">{complete.map((design, i) => <button type="button" key={design.id} aria-label={`View saved design ${complete.length - i}`} aria-pressed={selectedId === design.id} disabled={busy} onClick={() => { selected.current = design.id; setSelectedId(design.id); onSelected(design); }}><img src={design.previewUrl ?? design.imageUrl} alt={`Saved artwork ${complete.length - i}`} /></button>)}</div>
        <label className={styles.refine}><input type="checkbox" checked={refine} disabled={busy} onChange={e => setRefine(e.target.checked)} />Refine the selected image</label>
        {refine && <p className={styles.note}>Describe your changes in the AI prompt. Uses 1 image.</p>}
      </>}
    </> : <>
      {buyButton}
      <p className={styles.note}>{designPacks[0].images} images for {designPackPrice} · <span className={styles.savings}>{savings}</span></p>
      <p className={styles.note}>One-time payment · No subscription</p>
    </>}
    {message && <p className={styles.note} role="status">{message}</p>}
    {error && <p className={styles.error} role="alert">{error} <button type="button" onClick={() => void refresh().then(() => setError("")).catch(e => setError(e.message))}>Refresh status</button></p>}
  </div>;
}
