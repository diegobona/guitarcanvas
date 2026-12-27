import { ArrowRight, Check, LoaderCircle, LockKeyhole, Star, X } from "lucide-react";
import type { RefObject } from "react";
import { designPacks, formatUsd, savingsPercent, type DesignPackId } from "@/lib/ai/offer";
import styles from "./image-pack-dialog.module.css";

type Props = {
  dialog: RefObject<HTMLDialogElement | null>;
  opening: DesignPackId | null;
  error: string;
  disabled: boolean;
  onBuy: (id: DesignPackId) => void;
};

export function ImagePackDialog({ dialog, opening, error, disabled, onBuy }: Props) {
  return <dialog ref={dialog} className={styles.dialog} aria-labelledby="pack-title" aria-describedby="pack-summary"
    onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
    <div className={styles.content}>
      <button type="button" className={styles.close} aria-label="Close image packs" onClick={() => dialog.current?.close()}>
        <X size={20} aria-hidden />
      </button>
      <h2 id="pack-title">Choose your image pack</h2>
      <p className={styles.summary} id="pack-summary">
        <span>One-time purchase · No subscription</span>
        <span className={styles.validity}><Check size={15} strokeWidth={2.5} aria-hidden />No expiration</span>
      </p>
      <div className={styles.options} aria-busy={Boolean(opening)}>
        {designPacks.map(pack => {
          const isPro = pack.id === "pro";
          const savings = savingsPercent(pack);
          const price = formatUsd(pack.amountCents);
          const unit = formatUsd(pack.amountCents / pack.images);
          return <button key={pack.id} type="button" className={styles.pack} data-pack={pack.id}
            disabled={disabled || Boolean(opening)} onClick={() => onBuy(pack.id)}>
            {isPro && <span className={styles.best}><Star size={12} fill="currentColor" aria-hidden />Best value</span>}
            <span className={styles.name}>{pack.name}</span>
            <strong className={styles.price}>{price}</strong>
            <span className={styles.breakdown}>{pack.images} images · <span className={styles.unit}>{unit} each</span></span>
            {savings > 0 && <span className={styles.saving}>Save {savings}%</span>}
            <span className={styles.buy}>
              {opening === pack.id ? <><LoaderCircle className={styles.spin} size={16} aria-hidden /> Opening…</> :
                <>Buy now <ArrowRight size={16} aria-hidden /></>}
            </span>
          </button>;
        })}
      </div>
      {error && <p role="alert" className={styles.error}>{error}</p>}
      <p className={styles.detail}>Each generation or refinement uses 1 image. Failed attempts don’t count. Savings are per image compared with Starter.</p>
      <p className={styles.secure}><LockKeyhole size={14} aria-hidden /> Secure checkout with Stripe</p>
    </div>
  </dialog>;
}
