"use client";

import Link from "next/link";
import { Check, ChevronDown, Download, ImagePlus, LoaderCircle, RefreshCw, RotateCcw, Sparkles, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { EditorCanvas } from "@/components/pickguard/EditorCanvas";
import { defaultArtworkPlacement, designStyles, designStyleGroups, type AiDesign, type AiSession, type ArtworkPlacement, type DesignStyle, type PickupLayout } from "@/lib/ai/contracts";
import { prepareUpload, readAiSession } from "@/lib/ai/client";
import { getArtworkGuard } from "@/lib/ai/artwork";
import { downloadDesignPack, getMockupDataUrl } from "@/lib/ai/designPack";
import { getInitialStickerTransform, type RenderedStickerTransform, type StickerTransform, type UploadedPhoto } from "@/lib/pickguard/geometry";
import { aiPickguardShapes, getAiPickguardShape, getAiPickupLayout, normalizeAiPickupLayout, type AiPreviewShape as PreviewShape } from "@/lib/ai/pickguardOptions";
import { getTemplateById } from "@/lib/pickguard/templates";
import styles from "./ai-studio.module.css";

type Draft = {
  prompt: string; style: DesignStyle; selectedId: string | null; shape: PreviewShape;
  layout: PickupLayout; photo: UploadedPhoto | null; reference: UploadedPhoto | null;
  placement: ArtworkPlacement; transform: StickerTransform; revision: string;
};
const initialDraft: Draft = {
  prompt: "", style: "custom", selectedId: null, shape: "strat", layout: "sss", photo: null,
  reference: null, placement: defaultArtworkPlacement,
  transform: { x: 0, y: 0, scale: 1, rotation: 0 }, revision: "",
};
let savedDraft: Draft | undefined;
let savedSession: AiSession | null = null;

const errorText = (error: unknown) => error instanceof Error ? error.message : "Something went wrong. Please try again.";
const conceptName = (slot: number) => slot === 3 ? "Refined design" : `Concept ${slot + 1}`;
const noChange = () => {};
const shapeGroups = [...new Set(aiPickguardShapes.map(shape => shape.group))];
// EditorCanvas requires a template for its separate pattern-overlay mode. AI mode
// passes design=null and draws only the generated transparent pickguard raster.
const unusedPatternTemplate = getTemplateById("strat");

export function AiDesignStudio() {
  const [draft, setDraft] = useState<Draft>(() => {
    const draft = savedDraft ?? initialDraft;
    const shape = getAiPickguardShape(draft.shape).id;
    return { ...draft, shape, layout: normalizeAiPickupLayout(shape, draft.layout) };
  });
  const [session, setSession] = useState<AiSession | null>(() => savedSession);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [guard, setGuard] = useState<UploadedPhoto | null>(null);
  const [guardReadyKey, setGuardReadyKey] = useState("");
  const [guardError, setGuardError] = useState<string | null>(null);
  const [previewAttempt, setPreviewAttempt] = useState(0);
  const [previewMode, setPreviewMode] = useState<"guard" | "guitar">("guard");
  const [renderedTransform, setRenderedTransform] = useState<RenderedStickerTransform | null>(null);
  const [uploading, setUploading] = useState<"reference" | "guitar" | null>(null);
  const [exporting, setExporting] = useState(false);
  const alive = useRef(false);
  const promptEdited = useRef(savedDraft !== undefined);
  const purchaseDialog = useRef<HTMLDialogElement>(null);
  const refInput = useRef<HTMLInputElement>(null);
  const guitarInput = useRef<HTMLInputElement>(null);

  const patch = useCallback((values: Partial<Draft>) => {
    if ("prompt" in values || "style" in values) promptEdited.current = true;
    setDraft(previous => {
      const next = { ...previous, ...values };
      savedDraft = next;
      if ("prompt" in values || "style" in values) {
        try { sessionStorage.setItem("guitarcanvas-ai-prompt", JSON.stringify({ prompt: next.prompt, style: next.style })); } catch { /* Editing still works when browser storage is unavailable. */ }
      }
      return next;
    });
  }, []);
  const updateSession = useCallback((next: AiSession | null) => {
    savedSession = next;
    if (!alive.current) return;
    setSession(next);
    if (next) {
      setDraft(previous => {
        const first = next.designs.find(design => design.status === "complete");
        const nextDraft = { ...previous, ...(promptEdited.current ? {} : { prompt: next.prompt, style: next.style }), selectedId: previous.selectedId ?? first?.id ?? null };
        savedDraft = nextDraft;
        return nextDraft;
      });
    }
  }, []);
  const refresh = useCallback(async (quiet = false) => {
    try {
      const data = await readAiSession();
      if (!alive.current) return;
      updateSession(data.session);
    } catch (failure) {
      if (alive.current && !quiet) setError(errorText(failure));
    } finally {
      if (alive.current) setChecking(false);
    }
  }, [updateSession]);

  useEffect(() => {
    alive.current = true;
    const restorePrompt = () => {
      if (promptEdited.current) return;
      try {
        const stored = JSON.parse(sessionStorage.getItem("guitarcanvas-ai-prompt") ?? "null");
        if (stored && typeof stored.prompt === "string" && designStyles.some(style => style.id === stored.style)) {
          patch({ prompt: stored.prompt.slice(0, 1200), style: stored.style });
        }
      } catch { /* Ignore an unavailable or outdated draft. */ }
    };
    queueMicrotask(() => { if (alive.current) restorePrompt(); });
    readAiSession().then(data => {
      if (!alive.current) return;
      updateSession(data.session);
    }).catch(failure => {
      if (alive.current) setError(errorText(failure));
    }).finally(() => {
      if (alive.current) setChecking(false);
    });
    return () => { alive.current = false; };
  }, [patch, updateSession]);

  const hasPending = session?.designs.some(design => design.status === "pending") ?? false;
  useEffect(() => {
    if (!hasPending) return;
    const timer = window.setInterval(() => void refresh(true), 5_000);
    return () => window.clearInterval(timer);
  }, [hasPending, refresh]);

  const selected = session?.designs.find(design => design.id === draft.selectedId && design.status === "complete") ?? session?.designs.find(design => design.status === "complete");
  const selectedStyle = designStyles.find(style => style.id === draft.style) ?? designStyles[0];
  const selectedShape = getAiPickguardShape(draft.shape);
  const revisionDesign = session?.designs.find(design => design.slot === 3);
  const previewUrl = selected?.previewUrl ?? selected?.imageUrl;
  const guardKey = `${selected?.id ?? ""}:${draft.shape}:${draft.layout}:${JSON.stringify(draft.placement)}`;
  const guardReady = Boolean(guard && guardReadyKey === guardKey);

  useEffect(() => {
    if (!previewUrl) return;
    let current = true;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setGuardError(null);
      getArtworkGuard(draft.shape, previewUrl, draft.placement, draft.layout, "preview", controller.signal).then(result => {
        if (current) { setGuard(result); setGuardReadyKey(guardKey); setGuardError(null); }
      }).catch(failure => { if (current) setGuardError(errorText(failure)); });
    }, 120);
    return () => { current = false; controller.abort(); window.clearTimeout(timer); };
  }, [previewUrl, draft.shape, draft.layout, draft.placement, guardKey, previewAttempt]);

  function requestGeneration() {
    if (draft.prompt.trim().length < 10) {
      setError("Describe your pattern in at least 10 characters, including colors or a motif.");
      return;
    }
    setError(null);
    purchaseDialog.current?.showModal();
  }

  async function upload(file: File | undefined, kind: "reference" | "guitar") {
    if (!file) return;
    setUploading(kind);
    setError(null);
    try {
      const image = await prepareUpload(file, kind === "reference" ? 1600 : 2400);
      if (kind === "reference") patch({ reference: image });
      else { patch({ photo: image, transform: getInitialStickerTransform(image) }); setRenderedTransform(null); setPreviewMode("guitar"); }
    } catch (failure) { setError(errorText(failure)); }
    finally { setUploading(null); }
  }

  async function download() {
    if (!selected?.imageUrl || !guard || !guardReady || exporting) return;
    setExporting(true);
    setError(null);
    try {
      const exportGuard = await getArtworkGuard(draft.shape, selected.imageUrl, draft.placement, draft.layout, "export");
      const mockupDataUrl = draft.photo ? await getMockupDataUrl({ photo: draft.photo, guard: exportGuard, stickerTransform: renderedTransform ?? draft.transform }) : undefined;
      await downloadDesignPack({ artworkUrl: selected.imageUrl, guard: exportGuard, mockupDataUrl, prompt: session?.prompt ?? draft.prompt, style: session?.style ?? draft.style, shape: draft.shape, layout: draft.layout, placement: draft.placement, designId: selected.id, revision: selected.slot === 3 ? session?.revisionPrompt ?? draft.revision : undefined });
    } catch (failure) { setError(errorText(failure)); }
    finally { setExporting(false); }
  }

  const moveGuard = useCallback((transform: StickerTransform) => patch({ transform }), [patch]);
  const setStage = useCallback(() => {}, []);
  const chooseShape = (shape: PreviewShape) => {
    patch({ shape, layout: normalizeAiPickupLayout(shape, draft.layout) });
    setRenderedTransform(null);
  };
  const refreshDesigns = () => {
    setChecking(true);
    setError(null);
    setPreviewAttempt(value => value + 1);
    void refresh();
  };
  const expiresLabel = session ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(session.expiresAt) : "";

  return (
    <main className={styles.page}>
      <header className={styles.intro}>
        <h1>AI pickguard designer</h1>
        <div className={styles.introMeta}><span className={styles.badge}>AI artwork</span><Link href="/design-pack/">Design pack details</Link></div>
      </header>

      <div className={styles.workspace}>
        <aside className={styles.brief} aria-labelledby="brief-title">
          <h2 id="brief-title">Describe your design</h2>
          <fieldset disabled={Boolean(uploading)} className={styles.fields}>
            <label className={styles.label}>AI prompt<textarea className={styles.promptArea} maxLength={1200} rows={6} placeholder="Describe the pattern you want: midnight blue, gold Japanese waves, bold flowing lines…" value={draft.prompt} onChange={event => patch({ prompt: event.target.value })} /></label>
            <div className={styles.promptFooter}><span>Colors, motifs, and the style you imagine.</span></div>
            <label className={styles.label}><span className={styles.fieldHeading}>Style <small>{designStyles.length} options</small></span><span className={styles.select}><select aria-label="Style" aria-describedby="style-description" value={draft.style} onChange={event => patch({ style: event.target.value as DesignStyle })}>{designStyleGroups.map(group => <optgroup key={group} label={group}>{designStyles.filter(style => style.group === group).map(style => <option key={style.id} value={style.id}>{style.label}</option>)}</optgroup>)}</select><ChevronDown size={16} aria-hidden /></span><small id="style-description" className={styles.fieldHelp}>{selectedStyle.description}</small></label>
            <div className={styles.reference}>
              <input ref={refInput} className={styles.fileInput} type="file" accept="image/jpeg,image/png" aria-label="Upload optional artwork reference" onChange={event => { void upload(event.target.files?.[0], "reference"); event.currentTarget.value = ""; }} />
              {draft.reference ? <div className={styles.uploaded}><img src={draft.reference.dataUrl} alt="Your artwork reference" /><span><strong>Reference</strong><small>{draft.reference.name}</small></span><button type="button" aria-label="Remove artwork reference" onClick={() => patch({ reference: null })}><X size={18} /></button></div> : <button className={styles.referenceButton} type="button" onClick={() => refInput.current?.click()}><ImagePlus size={17} aria-hidden />{uploading === "reference" ? "Preparing…" : "Add reference"}<small>Optional</small></button>}
            </div>
          </fieldset>
          {error && <p className={styles.error} role="alert">{error}</p>}
          <div className={styles.promptActions}>
            <button className={styles.primary} type="button" disabled={Boolean(uploading)} onClick={requestGeneration}><Sparkles size={18} aria-hidden />Generate with AI</button>
            <p className={styles.limit}>$19 / design pack · Purchase required</p>
            <p className={styles.privacy}>Coming soon. No payment is taken today.</p>
          </div>
          <details className={styles.styleGuide}><summary>Style guide <ChevronDown size={16} aria-hidden /></summary>{designStyleGroups.map(group => <div className={styles.styleGroup} key={group}><h3>{group}</h3>{designStyles.filter(style => style.group === group).map(style => <button type="button" key={style.id} aria-pressed={draft.style === style.id} disabled={Boolean(uploading)} onClick={() => patch({ style: style.id })}><strong>{style.label}</strong><span>{style.description}</span></button>)}</div>)}</details>
        </aside>

        <section className={styles.canvasArea} aria-label="Your AI concepts and preview">
          {session && <div className={styles.previewHistory}><span>Previous designs</span><button className={styles.textButton} type="button" disabled={checking} onClick={refreshDesigns}><RefreshCw size={13} aria-hidden />Refresh</button></div>}
          {session && <div className={`${styles.concepts} ${revisionDesign ? styles.conceptsFour : ""}`} aria-label="Design concepts">
            {[0, 1, 2].map(slot => <ConceptCard key={slot} design={session.designs.find(design => design.slot === slot)} slot={slot} selectedId={selected?.id} shape={draft.shape} layout={draft.layout} previewAttempt={previewAttempt} onSelect={id => patch({ selectedId: id, placement: defaultArtworkPlacement })} />)}
            {revisionDesign && <ConceptCard design={revisionDesign} slot={3} selectedId={selected?.id} shape={draft.shape} layout={draft.layout} previewAttempt={previewAttempt} onSelect={id => patch({ selectedId: id, placement: defaultArtworkPlacement })} />}
          </div>}

          <div className={styles.previewHeading}><h2>Preview</h2></div>
          <div className={styles.shapeFields}>
            <label className={styles.label}>Shape<span className={styles.select}><select aria-label="Preview shape" value={draft.shape} onChange={event => chooseShape(event.target.value as PreviewShape)}>{shapeGroups.map(group => <optgroup key={group} label={group}>{aiPickguardShapes.filter(shape => shape.group === group).map(shape => <option key={shape.id} value={shape.id}>{shape.label}</option>)}</optgroup>)}</select><ChevronDown size={16} aria-hidden /></span></label>
            <label className={styles.label}>Pickups<span className={styles.select}><select aria-label="Pickup layout" aria-describedby="shape-description" value={draft.layout} disabled={selectedShape.layouts.length === 1} onChange={event => { patch({ layout: normalizeAiPickupLayout(draft.shape, event.target.value) }); setRenderedTransform(null); }}>{selectedShape.layouts.map(layout => <option key={layout.id} value={layout.id}>{layout.label}</option>)}</select><ChevronDown size={16} aria-hidden /></span></label>
          </div>
          <details className={styles.shapeGuide}><summary>Shape guide <ChevronDown size={16} aria-hidden /></summary><p id="shape-description" className={styles.shapeNote}>{selectedShape.note}</p><div className={styles.shapeGallery}>{aiPickguardShapes.map(shape => <button type="button" key={shape.id} aria-pressed={draft.shape === shape.id} onClick={() => chooseShape(shape.id)}><ShapeSilhouette shape={shape.id} /><span>{shape.label}</span></button>)}</div></details>

          <div className={styles.preview} aria-busy={Boolean(selected && !guardReady && !guardError)}>
            {selected ? <>
              <input ref={guitarInput} className={styles.fileInput} type="file" accept="image/jpeg,image/png" aria-label="Upload your guitar photo" onChange={event => { void upload(event.target.files?.[0], "guitar"); event.currentTarget.value = ""; }} />
              <div className={styles.previewToolbar}><div className={styles.viewTabs} aria-label="Preview view"><button type="button" aria-pressed={previewMode === "guard"} onClick={() => setPreviewMode("guard")}>Pickguard</button><button type="button" aria-pressed={previewMode === "guitar"} onClick={() => setPreviewMode("guitar")}>On my guitar</button></div>{previewMode === "guitar" && draft.photo && <button className={styles.changePhoto} type="button" disabled={Boolean(uploading)} onClick={() => guitarInput.current?.click()}><ImagePlus size={16} aria-hidden />{uploading ? "Preparing…" : "Change photo"}</button>}</div>
              {previewMode === "guitar" ? draft.photo ? <>
                <EditorCanvas photo={draft.photo} pickguardPhoto={guardReady ? guard : null} template={unusedPatternTemplate} design={null} transform={draft.transform} stickerTransform={draft.transform} stringOverlay={null} onTransformChange={moveGuard} onStickerTransformChange={moveGuard} onStringOverlayChange={noChange} onPreviewStageChange={setStage} onRenderedStickerTransformChange={setRenderedTransform} />
                <p className={styles.previewFooter}>Drag the guard to position it. Your photo stays in this browser.</p>
                {!guardReady && !guardError && <span className={styles.loading}><LoaderCircle className={styles.spin} size={18} aria-hidden />Updating preview…</span>}
              </> : <div className={styles.photoEmpty}><ImagePlus size={32} aria-hidden /><h3>Try it on your guitar</h3><p>Shoot straight on, with your phone parallel to the guitar. No angled shots.</p><button className={styles.secondary} type="button" disabled={Boolean(uploading)} onClick={() => guitarInput.current?.click()}>{uploading ? "Preparing…" : "Upload guitar photo"}</button><small>Your photo stays in this browser.</small></div> : <div className={styles.guardStage}>{guard && <img src={guard.dataUrl} alt={`${conceptName(selected.slot)} on a ${selectedShape.label} pickguard`} />}{!guardReady && !guardError && <span className={styles.loading}><LoaderCircle className={styles.spin} size={18} aria-hidden />Updating preview…</span>}</div>}
              {guardError && <div className={styles.error} role="alert">{guardError} <button className={styles.textButton} type="button" onClick={refreshDesigns}>Retry preview</button></div>}
            </> : <div className={styles.empty}><ShapeSilhouette shape={draft.shape} layout={draft.layout} variant="empty" /><strong>Your canvas is ready.</strong><p>Your AI-generated pattern will appear here.</p></div>}
          </div>
          <p className={styles.fitNote}>Visual preview · not a 1:1 cutting template.</p>
          {selected && <details className={styles.adjustments}><summary>Position artwork <ChevronDown size={16} aria-hidden /></summary><div className={styles.sliders}>{([
            ["x", "Move horizontally", -0.5, 0.5, 0.01], ["y", "Move vertically", -0.5, 0.5, 0.01], ["scale", "Artwork size", 1, 3, 0.01], ["rotation", "Artwork rotation", -180, 180, 1],
          ] as const).map(([key, label, min, max, step]) => <label key={key}><span>{label}<output>{key === "rotation" ? `${draft.placement[key]}°` : `${Math.round(draft.placement[key] * 100)}%`}</output></span><input type="range" aria-label={label} min={min} max={max} step={step} value={draft.placement[key]} onChange={event => patch({ placement: { ...draft.placement, [key]: Number(event.target.value) } })} /></label>)}<button className={styles.textButton} type="button" onClick={() => patch({ placement: defaultArtworkPlacement })}><RotateCcw size={14} aria-hidden /> Reset placement</button></div></details>}


          {selected && <div className={styles.downloadBar}>
            <div className={styles.downloadInfo}><strong>Your design pack</strong><p>Original artwork · transparent PNG · PDF{draft.photo ? " · guitar mockup" : ""}</p></div>
            <button className={styles.primary} type="button" disabled={!guardReady || exporting || Boolean(uploading)} onClick={() => void download()}>{exporting ? <LoaderCircle className={styles.spin} size={17} aria-hidden /> : <Download size={17} aria-hidden />}{exporting ? "Preparing ZIP…" : "Download ZIP"}</button>
          </div>}
          {session && <p className={styles.sessionMeta}>Previous files available until <time dateTime={new Date(session.expiresAt).toISOString()}>{expiresLabel}</time></p>}
        </section>
      </div>
      <dialog ref={purchaseDialog} className={styles.purchaseDialog} aria-labelledby="purchase-title" aria-describedby="purchase-status" onClick={event => { if (event.target === event.currentTarget) purchaseDialog.current?.close(); }}>
        <div className={styles.purchaseContent}>
          <button className={styles.purchaseClose} type="button" aria-label="Close purchase details" onClick={() => purchaseDialog.current?.close()}><X size={20} aria-hidden /></button>
          <span className={styles.purchaseEyebrow}>AI design pack</span>
          <h2 id="purchase-title">Unlock AI design</h2>
          <p className={styles.purchasePrice}><strong>$19</strong><span>USD · planned one-time price</span></p>
          <ul className={styles.purchaseList}>
            <li><Check size={17} aria-hidden />3 AI-generated design options</li>
            <li><Check size={17} aria-hidden />1 AI revision of your favorite</li>
            <li><Check size={17} aria-hidden />Original artwork, transparent PNG &amp; PDF</li>
          </ul>
          <div className={styles.purchaseStatus} id="purchase-status"><strong>Coming soon</strong><p>AI generation requires a purchase. Sales are not open yet, so no payment will be taken.</p></div>
          <div className={styles.purchaseActions}><button className={styles.secondary} type="button" onClick={() => purchaseDialog.current?.close()}>Keep editing</button><Link className={styles.primary} href="/design-pack/">Design pack details</Link></div>
        </div>
      </dialog>
      <footer className={styles.scope}>AI-generated digital artwork. Printing and physical pickguards are not included.</footer>
    </main>
  );
}


function ShapeSilhouette({ shape, layout: pickupLayout, variant = "guide" }: { shape: PreviewShape; layout?: PickupLayout; variant?: "guide" | "empty" }) {
  const spec = getAiPickguardShape(shape);
  const layout = getAiPickupLayout(shape, pickupLayout ?? spec.defaultLayout);
  const maskId = `shape-${variant}-${shape}`;
  return <svg viewBox={`0 0 ${spec.width} ${spec.height}`} aria-hidden="true">
    <defs><mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width={spec.width} height={spec.height}>
      <path d={spec.edge} fill="white" />
      {layout.openings.map(([x, y, width, height, rotation = 0, radius = Math.min(12, height / 2)], index) => <rect key={index} x={x} y={y} width={width} height={height} rx={radius} fill="black" transform={`rotate(${rotation} ${x + width / 2} ${y + height / 2})`} />)}
      {spec.controls.map(([x, y, radius], index) => <circle key={`control-${index}`} cx={x} cy={y} r={radius} fill="black" />)}
      {spec.screws.map(([x, y], index) => <circle key={`screw-${index}`} cx={x} cy={y} r={2.25} fill="black" />)}
    </mask></defs>
    <rect width={spec.width} height={spec.height} fill="currentColor" mask={`url(#${maskId})`} />
  </svg>;
}

function ConceptCard({ design, slot, selectedId, shape, layout, previewAttempt, onSelect }: { design?: AiDesign; slot: number; selectedId?: string; shape: PreviewShape; layout: PickupLayout; previewAttempt: number; onSelect: (id: string) => void }) {
  const [thumbnail, setThumbnail] = useState<string | null>(null);
  const previewUrl = design?.previewUrl ?? design?.imageUrl;
  useEffect(() => {
    if (!previewUrl) return;
    let current = true;
    const controller = new AbortController();
    getArtworkGuard(shape, previewUrl, defaultArtworkPlacement, layout, "thumbnail", controller.signal).then(image => { if (current) setThumbnail(image.dataUrl); }).catch(() => { if (current) setThumbnail(null); });
    return () => { current = false; controller.abort(); };
  }, [previewUrl, shape, layout, previewAttempt]);
  const isReady = design?.status === "complete";
  const statusId = `concept-status-${slot}`;
  return <button type="button" className={`${styles.concept} ${selectedId === design?.id && isReady ? styles.selected : ""}`} disabled={!isReady} aria-label={conceptName(slot)} aria-describedby={isReady ? undefined : statusId} aria-pressed={isReady && selectedId === design?.id} onClick={() => design && onSelect(design.id)}><span className={styles.conceptImage}>{isReady && thumbnail ? <img src={thumbnail} alt="" /> : design?.status === "pending" ? <LoaderCircle className={styles.spin} size={22} aria-hidden /> : <span className={styles.placeholderPick} aria-hidden />}</span><span className={styles.conceptTitle}><strong>{slot === 3 ? "Refined" : conceptName(slot)}</strong>{selectedId === design?.id && isReady && <Check size={14} aria-hidden />}</span>{!isReady && <small id={statusId}>{design?.status === "failed" ? "Not completed" : design?.status === "pending" ? "Generating…" : "Not generated"}</small>}</button>;
}
