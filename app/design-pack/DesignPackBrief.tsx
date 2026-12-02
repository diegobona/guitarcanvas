"use client";

import { ArrowUpRight, Download, Mail } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { readBriefSelection } from "@/lib/pickguard/briefSelection";

import styles from "./design-pack.module.css";

type Props = { checkoutUrl: string | null; email: string | null };

function briefText(form: HTMLFormElement) {
  const data = new FormData(form);
  const model = String(data.get("model") ?? "").trim() || "To be confirmed";
  const finish = String(data.get("finish") ?? "").trim() || "Open to ideas";
  const idea = String(data.get("idea") ?? "").trim() || "To be discussed";

  return [
    "GuitarCanvas · Custom pickguard design pack",
    "One-time price: $19 USD",
    "",
    `Guitar: ${model}`,
    `Finish: ${finish}`,
    "",
    "Design direction",
    idea,
  ].join("\n");
}

export function DesignPackBrief({ checkoutUrl, email }: Props) {
  const modelInput = useRef<HTMLInputElement>(null);
  const finishInput = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const params = readBriefSelection(window.location.search);
    if (modelInput.current && !modelInput.current.value) {
      modelInput.current.value = (params.get("model") ?? "").slice(0, 80);
    }
    if (finishInput.current && !finishInput.current.value) {
      finishInput.current.value = (params.get("finish") ?? "").slice(0, 80);
    }
  }, []);

  function submitBrief(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = briefText(event.currentTarget);
    if (email) {
      const query = new URLSearchParams({ subject: "Custom pickguard design request · $19 pack", body });
      // Mail handlers use URI encoding, where spaces are %20 rather than +.
      window.location.href = `mailto:${email}?${query.toString().replaceAll("+", "%20")}`;
      setNotice(`Send the draft from your email app to ${email}. You can attach a guitar photo there.`);
      return;
    }
    const url = URL.createObjectURL(new Blob([body], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "guitarcanvas-design-brief.txt";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice("Your brief is ready in your downloads. This copy is for your own records.");
  }

  if (!checkoutUrl && !email) {
    return (
      <section className={styles.panel} aria-labelledby="design-brief-title">
        <div className={styles.form}>
          <div>
            <h2 id="design-brief-title">Coming soon</h2>
            <p>Start with your prompt in the AI designer. Generation will unlock after purchasing a design pack when sales open.</p>
          </div>
          <Link className={styles.action} href="/ai-design/">Describe your design <ArrowUpRight size={16} aria-hidden="true" /></Link>
          <p className={styles.footnote}>No payment is collected while sales are closed.</p>
        </div>
      </section>
    );
  }

  return (
    <section className={styles.panel} aria-labelledby="design-brief-title">
      {checkoutUrl && (
        <div className={styles.checkout}>
          <h2 id="design-brief-title">Get your design pack</h2>
          <p>Use your project email at checkout for your AI design pack.</p>
          <a className={styles.action} href={checkoutUrl}>Continue to checkout · $19 <ArrowUpRight size={16} aria-hidden="true" /></a>
        </div>
      )}
      <form onSubmit={submitBrief} className={styles.form}>
        <div>
          <h2 id={checkoutUrl ? undefined : "design-brief-title"}>{email ? "Your design request" : "Your design brief"}</h2>
          <p>{email
            ? "Describe your guitar and the look you have in mind. You can add a photo in your email."
            : checkoutUrl
              ? "Keep a copy of your ideas for your AI design session."
              : "Orders are currently closed. You can still prepare your design brief and download a copy."}</p>
        </div>
        <label htmlFor="pack-model">Guitar model
          <input id="pack-model" name="model" ref={modelInput} maxLength={80} placeholder="e.g. Squier Classic Vibe ’60s Strat" />
        </label>
        <label htmlFor="pack-finish">Pickguard finish
          <input id="pack-finish" name="finish" ref={finishInput} maxLength={80} placeholder="e.g. White pearl" />
        </label>
        <label htmlFor="pack-idea">Your design idea
          <textarea id="pack-idea" name="idea" maxLength={600} rows={3} placeholder="Colors, references, and details you’d like to try…" />
        </label>
        <button type="submit" className={checkoutUrl ? styles.secondary : styles.action}>
          {email ? <Mail size={17} aria-hidden="true" /> : <Download size={17} aria-hidden="true" />}
          {email ? "Open email draft" : "Download my brief"}
        </button>
        {email && <p className={styles.footnote}>Send your request to <a href={`mailto:${email}`}>{email}</a>.</p>}
        <p className={styles.notice} role="status">{notice}</p>
      </form>
    </section>
  );
}
