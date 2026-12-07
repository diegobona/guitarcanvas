"use client";

import { ArrowUpRight, Check, ChevronDown, Copy } from "lucide-react";
import { useId, useRef, useState } from "react";
import { buildMakerEnquiry, makerGuideAcceptance, makerGuideScope, makerGuideSteps, pickguardMakers, type MakerEnquiryDetails } from "@/lib/ai/makerGuide";
import styles from "./maker-guide.module.css";

export function MakerGuide(details: MakerEnquiryDetails) {
  const message = buildMakerEnquiry(details);
  const messageId = useId();
  const preview = useRef<HTMLDetailsElement>(null);
  const messageField = useRef<HTMLTextAreaElement>(null);
  const [copiedMessage, setCopiedMessage] = useState("");
  const [copyError, setCopyError] = useState(false);
  const copied = copiedMessage === message;

  async function copyMessage() {
    try {
      await navigator.clipboard.writeText(message);
      setCopiedMessage(message);
      setCopyError(false);
    } catch {
      setCopyError(true);
      if (preview.current) preview.current.open = true;
      messageField.current?.focus();
      messageField.current?.select();
    }
  }

  return (
    <details className={styles.guide}>
      <summary>
        <span><strong>Make it a real pickguard</strong><span>Find a maker · Share your artwork · Approve the fit</span></span>
        <ChevronDown size={19} aria-hidden="true" />
      </summary>
      <div className={styles.body}>
        <p className={styles.scope}>{makerGuideScope}</p>
        <ol className={styles.steps}>
          {makerGuideSteps.map(step => <li key={step.title}><strong>{step.title}</strong><p>{step.detail}</p></li>)}
        </ol>
        <h3>Two places to start</h3>
        <div className={styles.makers}>
          {pickguardMakers.map(maker => <article key={maker.name}>
            <span className={styles.route}>{maker.route}</span>
            <a href={maker.url} target="_blank" rel="noopener noreferrer">{maker.name}<ArrowUpRight size={16} aria-hidden="true" /></a>
            <p>{maker.description}</p>
          </article>)}
        </div>
        <p className={styles.note}>{makerGuideAcceptance}</p>
        <div className={styles.messageHeader}>
          <h3>Ask before you order</h3>
          <button type="button" onClick={() => void copyMessage()}>
            {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
            {copied ? "Message copied" : "Copy message for a maker"}
          </button>
        </div>
        <details className={styles.message} ref={preview}>
          <summary>View message · fill in your guitar details before sending</summary>
          <label htmlFor={messageId}>Message to send your maker</label>
          <textarea id={messageId} ref={messageField} readOnly value={message} rows={12} spellCheck={false} />
        </details>
        <p className={styles.status} role="status">{copyError ? "Copy is unavailable. The message is selected above; copy it manually." : copied ? "Copied. Fill in the brackets and send it through your maker's contact form or email." : ""}</p>
      </div>
    </details>
  );
}
