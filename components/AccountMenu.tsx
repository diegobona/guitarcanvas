"use client";

import { ChevronDown, LogOut, UserRound } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { openGoogleLogin } from "@/lib/payments/client";
import styles from "./account-menu.module.css";

type AccountStatus = { enabled: boolean; user: { email: string } | null };

export function AccountMenu() {
  const [status, setStatus] = useState<AccountStatus | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const refresh = useCallback(async () => {
    const response = await fetch("/api/auth/status", { cache: "no-store", credentials: "same-origin", signal: AbortSignal.timeout(15_000) });
    if (!response.ok) throw new Error("Could not load your account. Please try again.");
    return await response.json() as AccountStatus;
  }, []);

  useEffect(() => {
    let active = true;
    const update = () => {
      if (document.visibilityState !== "visible") return;
      void refresh().then(value => { if (active) { setStatus(value); setError(""); } }).catch(failure => { if (active) setError(failure.message); });
    };
    update();
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => { active = false; window.removeEventListener("focus", update); document.removeEventListener("visibilitychange", update); };
  }, [refresh]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [open]);

  async function signIn() {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const result = await openGoogleLogin();
      const url = new URL(result.url);
      if (url.protocol !== "https:" || url.hostname !== "accounts.google.com") throw new Error("Could not open Google sign-in.");
      window.location.assign(url.href);
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Please try again."); setOpen(true); }
    finally { setBusy(false); }
  }

  async function signOut() {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: "{}", signal: AbortSignal.timeout(15_000) });
      if (!response.ok || response.redirected) throw new Error("Could not sign out. Please try again.");
      window.location.reload();
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Please try again."); setBusy(false); }
  }

  if (status && !status.enabled) return null;
  const email = status?.user?.email;
  return <div ref={root} className={styles.account} onBlur={event => {
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget as Node)) setOpen(false);
  }}>
    {email ? <button ref={trigger} className={styles.trigger} type="button" title={email} aria-label={`Account: ${email}`} aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(value => !value)}>
      <span className={styles.avatar} aria-hidden>{email.charAt(0).toUpperCase()}</span>
      <span className={styles.label}>{email}</span><ChevronDown size={15} aria-hidden />
    </button> : <button ref={trigger} className={styles.trigger} type="button" disabled={busy || (!status && !error)} onClick={() => void signIn()}>
      <UserRound size={18} aria-hidden /><span>{busy ? "Opening…" : !status && !error ? "Loading…" : "Sign in"}</span>
    </button>}
    {open && <div id={panelId} className={styles.panel} role="region" aria-label="Your account">
      {email && <><span className={styles.caption}>Signed in with Google</span><strong className={styles.email}>{email}</strong>
        <button className={styles.signOut} type="button" disabled={busy} onClick={() => void signOut()}><LogOut size={17} aria-hidden />{busy ? "Signing out…" : "Sign out"}</button></>}
      {error && <p className={styles.error} role="alert">{error}</p>}
    </div>}
    {!open && error && <span className={styles.error} role="status">Account unavailable</span>}
  </div>;
}
