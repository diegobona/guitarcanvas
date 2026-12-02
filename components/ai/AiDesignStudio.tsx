"use client";

import Link from "next/link";
import { Check, ChevronDown, Download, ImagePlus, LoaderCircle, RefreshCw, RotateCcw, Sparkles, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { EditorCanvas } from "@/components/pickguard/EditorCanvas";
import { defaultArtworkPlacement, designStyles, designStyleGroups, type AiDesign, type AiSession, type ArtworkPlacement, type DesignStyle, type PickupLayout } from "@/lib/ai/contracts";
import { createAiSession, generateAiConcept, prepareUpload, readAiSession, reviseAiConcept } from "@/lib/ai/client";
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
  const [enabled, setEnabled] = useState(false);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [guard, setGuard] = useState<UploadedPhoto | null>(null);
  const [guardReadyKey, setGuardReadyKey] = useState("");
  const [guardError, setGuardError] = useState<string | null>(null);
  const [previewAttempt, setPreviewAttempt] = useState(0);
  const [previewMode, setPreviewMode] = useState<"guard" | "guitar">("guard");
  const [renderedTransform, setRenderedTransform] = useState<RenderedStickerTransform | null>(null);
  const [uploading, setUploading] = useState<"reference" | "guitar" | null>(null);
  const [exporting, setExporting] = useState(false);
  const alive = useRef(false);
  const running = useRef(false);
  const sessionRef = useRef(session);
  const refInput = useRef<HTMLInputElement>(null);
  const guitarInput = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  const patch = useCallback((values: Partial<Draft>) => {
    setDraft(previous => {
      const next = { ...previous, ...values };
      savedDraft = next;
      return next;
    });
  }, []);
  const updateSession = useCallback((next: AiSession | null) => {
    savedSession = next;
    sessionRef.current = next;
    if (!alive.current) return;
    setSession(next);
    if (next) {
      setDraft(previous => {
        const first = next.designs.find(design => design.status === "complete");
        const nextDraft = { ...previous, prompt: next.prompt, style: next.style, selectedId: previous.selectedId ?? first?.id ?? null };
        savedDraft = nextDraft;
        return nextDraft;
      });
    }
  }, []);
  const mergeDesign = useCallback((design: AiDesign) => {
    const current = sessionRef.current;
    if (!current) return;
    updateSession({ ...current, designs: [...current.designs.filter(item => item.slot !== design.slot), design].sort((a, b) => a.slot - b.slot) });
  }, [updateSession]);

  const refresh = useCallback(async (quiet = false) => {
    try {
      const data = await readAiSession();
      if (!alive.current) return;
      setEnabled(data.enabled);
      setNotice(data.message ?? null);
      updateSession(data.session);
    } catch (failure) {
      if (alive.current && !quiet) setError(errorText(failure));
    } finally {
      if (alive.current) setChecking(false);
    }
  }, [updateSession]);

  useEffect(() => {
    alive.current = true;
    readAiSession().then(data => {
      if (!alive.current) return;
      setEnabled(data.enabled);
      setNotice(data.message ?? null);
      updateSession(data.session);
    }).catch(failure => {
      if (alive.current) setError(errorText(failure));
    }).finally(() => {
      if (alive.current) setChecking(false);
    });
    return () => { alive.current = false; };
  }, [updateSession]);

  const hasPending = session?.designs.some(design => design.status === "pending") ?? false;
  useEffect(() => {
    if (!hasPending || busy) return;
    const timer = window.setInterval(() => void refresh(true), 5_000);
    return () => window.clearInterval(timer);
  }, [hasPending, busy, refresh]);

  const selected = session?.designs.find(design => design.id === draft.selectedId && design.status === "complete") ?? session?.designs.find(design => design.status === "complete");
  const selectedStyle = designStyles.find(style => style.id === draft.style) ?? designStyles[0];
  const selectedShape = getAiPickguardShape(draft.shape);
  const readyCount = session?.designs.filter(design => design.slot < 3 && design.status === "complete").length ?? 0;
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

  async function generate() {
    if (running.current || !enabled) return;
    if (!session && draft.prompt.trim().length < 10) {
      setError("Describe your idea in at least 10 characters, including a color or motif.");
      return;
    }
    running.current = true;
    setError(null);
    setBusy(session ? "Continuing your concepts…" : "Starting your design session…");
    try {
      let current = sessionRef.current;
      if (!current) {
        const data = await createAiSession({ prompt: draft.prompt.trim(), style: draft.style, referenceDataUrl: draft.reference?.dataUrl });
        if (!data.session) throw new Error(data.message ?? "Your design session could not be started.");
        current = data.session;
        updateSession(current);
      }
      for (let slot = 0; slot < 3; slot++) {
        if (!alive.current) break;
        const existing = sessionRef.current?.designs.find(item => item.slot === slot);
        if (existing?.status === "complete") continue;
        if (existing?.status === "pending") {
          setNotice("A concept is still being generated. Your saved session will update when it is ready.");
          break;
        }
        setBusy(`Creating concept ${slot + 1} of 3…`);
        const result = await generateAiConcept(slot);
        mergeDesign(result.design);
        if (result.design.status !== "complete") throw new Error(result.design.error ?? "This concept is not ready yet. Check your saved session.");
      }
    } catch (failure) {
      if (alive.current) setError(errorText(failure));
      try {
        const data = await readAiSession();
        updateSession(data.session);
      } catch { /* Keep already completed designs when recovery is unavailable. */ }
    } finally {
      running.current = false;
      if (alive.current) setBusy(null);
    }
  }

  async function revise() {
    if (running.current || !selected || !draft.revision.trim()) return;
    running.current = true;
    setError(null);
    setBusy("Refining your selected design…");
    try {
      const result = await reviseAiConcept(selected.id, draft.revision.trim());
      mergeDesign(result.design);
      if (result.design.status === "complete" && alive.current) patch({ selectedId: result.design.id, placement: defaultArtworkPlacement });
      if (result.design.status === "failed") throw new Error(result.design.error ?? "The revision could not be completed.");
    } catch (failure) {
      if (alive.current) setError(errorText(failure));
      try { const data = await readAiSession(); updateSession(data.session); } catch { /* The original design remains available. */ }
    } finally {
      running.current = false;
      if (alive.current) setBusy(null);
    }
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

  return (
    <main className={styles.page}>
      <header className={styles.intro}>
        <div><span className={styles.eyebrow}><Sparkles size={15} aria-hidden /> AI design studio</span><h1>Your idea.<br /><em>Your pickguard.</em></h1><p>Describe a design, explore three AI concepts, and make your favorite your own.</p></div>
        <div className={styles.beta}><strong>Free beta</strong><span>3 concepts · 1 AI refinement</span><Link href="/design-pack/">About the $19 design pack</Link></div>
      </header>

      <div className={styles.workspace}>
        <aside className={styles.brief} aria-labelledby="brief-title">
          <h2 id="brief-title">Start with an idea</h2>
          <p className={styles.muted}>A few colors, a motif, a mood. AI creates the artwork; you choose the direction.</p>
          <fieldset disabled={Boolean(session) || Boolean(busy) || Boolean(uploading)} className={styles.fields}>
            <label className={styles.label}><span className={styles.fieldHeading}>Style <small>{designStyles.length} directions</small></span><span className={styles.select}><select aria-label="Style" aria-describedby="style-description" value={draft.style} onChange={event => patch({ style: event.target.value as DesignStyle })}>{designStyleGroups.map(group => <optgroup key={group} label={group}>{designStyles.filter(style => style.group === group).map(style => <option key={style.id} value={style.id}>{style.label}</option>)}</optgroup>)}</select><ChevronDown size={16} aria-hidden /></span><small id="style-description" className={styles.fieldHelp}>{selectedStyle.description}</small></label>
            <label className={styles.label}>Your design idea<textarea maxLength={1200} rows={5} placeholder="Deep navy and warm gold, flowing Japanese waves, clean lines with plenty of breathing room…" value={draft.prompt} onChange={event => patch({ prompt: event.target.value })} /></label>
            {!session && <button className={styles.example} type="button" onClick={() => patch({ prompt: "Deep navy and warm gold Japanese waves, clean flowing lines, generous negative space and a subtle vintage feel.", style: "japanese" })}>Use this example</button>}
            <div className={styles.reference}>
              <input ref={refInput} className={styles.fileInput} type="file" accept="image/jpeg,image/png" aria-label="Upload optional artwork reference" onChange={event => { void upload(event.target.files?.[0], "reference"); event.currentTarget.value = ""; }} />
              {draft.reference ? <div className={styles.uploaded}><img src={draft.reference.dataUrl} alt="Your artwork reference" /><span><strong>Artwork reference</strong><small>{draft.reference.name}</small></span><button type="button" aria-label="Remove artwork reference" onClick={() => patch({ reference: null })}><X size={18} /></button></div> : <button className={styles.referenceButton} type="button" onClick={() => refInput.current?.click()}><ImagePlus size={19} aria-hidden /><span>{uploading === "reference" ? "Preparing image…" : "Add an artwork reference"}<small>Optional · JPG or PNG</small></span></button>}
            </div>
          </fieldset>
          <details className={styles.styleGuide}><summary>Explore all {designStyles.length} style directions <ChevronDown size={16} aria-hidden /></summary><p>Use these as a starting point. Add your own colors, motifs, or mix of styles in your idea.</p>{designStyleGroups.map(group => <div className={styles.styleGroup} key={group}><h3>{group}</h3>{designStyles.filter(style => style.group === group).map(style => <button type="button" key={style.id} aria-pressed={draft.style === style.id} disabled={Boolean(session) || Boolean(busy) || Boolean(uploading)} onClick={() => patch({ style: style.id })}><strong>{style.label}</strong><span>{style.description}</span></button>)}</div>)}</details>
          <p className={styles.privacy}>Your description and optional reference are sent to our AI image service. Only upload reference images you have permission to use.</p>
          {session && <p className={styles.sessionNote}>The style and idea above are saved for this session. {revisionDesign?.status === "complete" ? "Your AI refinement is saved too." : "Use the included refinement below to request an artwork change."} You can keep trying different shapes, pickup layouts and artwork placement. Your designs stay available for 24 hours.</p>}
          <button className={styles.primary} type="button" disabled={!enabled || checking || Boolean(busy) || Boolean(uploading) || hasPending || readyCount === 3} onClick={() => void generate()}>{busy ? <LoaderCircle className={styles.spin} size={18} aria-hidden /> : <Sparkles size={18} aria-hidden />}{checking ? "Checking availability…" : busy ?? (readyCount === 3 ? "Three concepts ready" : session ? "Continue generating concepts" : "Generate 3 concepts")}</button>
          <p className={styles.limit}>One free session per network each day, subject to daily capacity. No payment required.</p>
          <button className={styles.textButton} type="button" disabled={checking || Boolean(busy)} onClick={() => { setChecking(true); setError(null); setPreviewAttempt(value => value + 1); void refresh(); }}><RefreshCw size={14} aria-hidden /> Refresh saved session</button>
        </aside>

        <section className={styles.canvasArea} aria-label="Your AI concepts and preview">
          {error && <div className={styles.error} role="alert">{error}</div>}
          {notice && <p className={styles.notice} role="status">{notice}</p>}
          {!enabled && !checking && !error && <p className={styles.notice} role="status">AI generation is not available right now. Please check back soon.</p>}

          <div className={styles.previewHeading}><div><h2>{selected ? conceptName(selected.slot) : "Make something that feels like you."}</h2><p>{selected ? "Explore the shape, then try it on your own guitar." : "Your concepts will appear here as each image finishes."}</p></div>{busy && <span className={styles.working} role="status"><LoaderCircle className={styles.spin} size={16} aria-hidden />{busy}</span>}</div>
          <div className={styles.shapeFields}>
            <label className={styles.label}><span className={styles.fieldHeading}>Preview shape <small>{aiPickguardShapes.length} shapes</small></span><span className={styles.select}><select aria-label="Preview shape" value={draft.shape} onChange={event => chooseShape(event.target.value as PreviewShape)}>{shapeGroups.map(group => <optgroup key={group} label={group}>{aiPickguardShapes.filter(shape => shape.group === group).map(shape => <option key={shape.id} value={shape.id}>{shape.label}</option>)}</optgroup>)}</select><ChevronDown size={16} aria-hidden /></span></label>
            <label className={styles.label}>Pickup layout<span className={styles.select}><select aria-label="Pickup layout" aria-describedby="shape-description" value={draft.layout} disabled={selectedShape.layouts.length === 1} onChange={event => { patch({ layout: normalizeAiPickupLayout(draft.shape, event.target.value) }); setRenderedTransform(null); }}>{selectedShape.layouts.map(layout => <option key={layout.id} value={layout.id}>{layout.label}</option>)}</select><ChevronDown size={16} aria-hidden /></span></label>
          </div>
          <p id="shape-description" className={styles.shapeNote}>{selectedShape.note} Changing shape or layout uses the same artwork.</p>
          <details className={styles.shapeGuide}><summary>Compare all {aiPickguardShapes.length} shapes <ChevronDown size={16} aria-hidden /></summary><div className={styles.shapeGallery}>{aiPickguardShapes.map(shape => <button type="button" key={shape.id} aria-pressed={draft.shape === shape.id} onClick={() => chooseShape(shape.id)}><ShapeSilhouette shape={shape.id} /><span>{shape.label}</span></button>)}</div></details>

          <div className={styles.preview} aria-busy={Boolean(selected && !guardReady && !guardError)}>
            {selected ? <>
              <div className={styles.previewToolbar}><div className={styles.viewTabs} aria-label="Preview view"><button type="button" aria-pressed={previewMode === "guard" || !draft.photo} onClick={() => setPreviewMode("guard")}>Pickguard</button><button type="button" aria-pressed={previewMode === "guitar" && Boolean(draft.photo)} disabled={!draft.photo} onClick={() => setPreviewMode("guitar")}>On my guitar</button></div><span>Visual preview</span></div>
              {previewMode === "guitar" && draft.photo ? <EditorCanvas photo={draft.photo} pickguardPhoto={guardReady ? guard : null} template={unusedPatternTemplate} design={null} transform={draft.transform} stickerTransform={draft.transform} stringOverlay={null} onTransformChange={moveGuard} onStickerTransformChange={moveGuard} onStringOverlayChange={noChange} onPreviewStageChange={setStage} onRenderedStickerTransformChange={setRenderedTransform} /> : <div className={styles.guardStage}>{guard && <img src={guard.dataUrl} alt={`${conceptName(selected.slot)} on a ${selectedShape.label} pickguard`} />}{!guardReady && !guardError && <span className={styles.loading}><LoaderCircle className={styles.spin} size={20} aria-hidden />Updating preview…</span>}</div>}
              {guardError && <p className={styles.error} role="alert">{guardError}</p>}
            </> : <div className={styles.empty}><div className={styles.artSymbol} aria-hidden><span /><span /><span /></div><strong>A small canvas. Endless possibilities.</strong><p>Choose a style and tell us what you have in mind.<br />No design experience needed.</p><span>Three AI concepts, made for your idea</span></div>}
          </div>
          <p className={styles.fitNote}>Shapes and openings are visual guides. These previews are not 1:1 templates or verified cutting files.</p>

          {selected && <>
            <details className={styles.adjustments}><summary>Adjust artwork inside the pickguard <ChevronDown size={16} aria-hidden /></summary><div className={styles.sliders}>{([
              ["x", "Move horizontally", -0.5, 0.5, 0.01], ["y", "Move vertically", -0.5, 0.5, 0.01], ["scale", "Artwork size", 1, 3, 0.01], ["rotation", "Artwork rotation", -180, 180, 1],
            ] as const).map(([key, label, min, max, step]) => <label key={key}><span>{label}<output>{key === "rotation" ? `${draft.placement[key]}°` : key === "scale" ? `${Math.round(draft.placement[key] * 100)}%` : `${Math.round(draft.placement[key] * 100)}%`}</output></span><input type="range" aria-label={label} min={min} max={max} step={step} value={draft.placement[key]} onChange={event => patch({ placement: { ...draft.placement, [key]: Number(event.target.value) } })} /></label>)}<button className={styles.textButton} type="button" onClick={() => patch({ placement: defaultArtworkPlacement })}><RotateCcw size={14} aria-hidden /> Reset artwork placement</button></div></details>
            <div className={styles.guitarUpload}><input ref={guitarInput} className={styles.fileInput} type="file" accept="image/jpeg,image/png" aria-label="Upload your guitar photo" onChange={event => { void upload(event.target.files?.[0], "guitar"); event.currentTarget.value = ""; }} /><div><strong>See it on your guitar</strong><p>Shoot straight on, with the phone parallel to the guitar. No angled shots. Your guitar photo stays in this browser.</p>{draft.photo && <small>{draft.photo.name} · Drag the guard into place, then adjust its size and angle.</small>}</div><button className={styles.secondary} type="button" disabled={Boolean(uploading)} onClick={() => guitarInput.current?.click()}><ImagePlus size={17} aria-hidden />{uploading === "guitar" ? "Preparing…" : draft.photo ? "Change photo" : "Upload guitar photo"}</button></div>
          </>}

          <div className={styles.concepts} ref={resultsRef} aria-label="Design concepts">
            {[0, 1, 2].map(slot => <ConceptCard key={slot} design={session?.designs.find(design => design.slot === slot)} slot={slot} selectedId={selected?.id} shape={draft.shape} layout={draft.layout} previewAttempt={previewAttempt} active={Boolean(busy?.includes(`concept ${slot + 1}`))} onSelect={id => { patch({ selectedId: id, placement: defaultArtworkPlacement }); }} />)}
            {revisionDesign && <ConceptCard design={revisionDesign} slot={3} selectedId={selected?.id} shape={draft.shape} layout={draft.layout} previewAttempt={previewAttempt} active={Boolean(busy?.includes("Refining"))} onSelect={id => patch({ selectedId: id, placement: defaultArtworkPlacement })} />}
          </div>

          {selected && <section className={styles.refine} aria-labelledby="refine-title"><div><h2 id="refine-title">Make it yours</h2><p>{revisionDesign?.status === "complete" ? "Your AI refinement is ready. Compare it with the original concepts above." : "One AI refinement is included. Describe the change you want to make to your selected concept."}</p></div>{revisionDesign?.status !== "complete" && <><label className={styles.label}>What would you change?<textarea rows={2} maxLength={600} placeholder="Use less gold, make the waves larger, and simplify the background…" value={draft.revision} disabled={Boolean(busy) || revisionDesign?.status === "pending"} onChange={event => patch({ revision: event.target.value })} /></label><button className={styles.secondary} type="button" disabled={draft.revision.trim().length < 3 || Boolean(busy) || hasPending || !enabled} onClick={() => void revise()}><Sparkles size={16} aria-hidden />{revisionDesign?.status === "failed" ? "Retry refinement" : `Refine ${conceptName(selected.slot).toLowerCase()}`}</button></>}</section>}

          {selected && <section className={styles.delivery} aria-labelledby="download-title"><div><h2 id="download-title">Keep your design</h2><p>Download the full-resolution artwork, a transparent pickguard preview, a design reference PDF, and {draft.photo ? "your guitar mockup" : "a read-me guide"} in one ZIP.</p><small>{draft.photo ? "Your guitar photo is added to the download locally." : "Add your guitar photo above to include an on-guitar mockup."} Downloads are included during the free beta.</small></div><button className={styles.primary} type="button" disabled={!guardReady || exporting || Boolean(uploading)} onClick={() => void download()}>{exporting ? <LoaderCircle className={styles.spin} size={17} aria-hidden /> : <Download size={17} aria-hidden />}{exporting ? "Preparing your ZIP…" : "Download design pack"}</button></section>}
        </section>
      </div>
      <footer className={styles.scope}>AI-generated digital artwork. No physical pickguard or printing is included. A production shop must confirm its own template, dimensions, and print specifications before making anything.</footer>
    </main>
  );
}

function ShapeSilhouette({ shape }: { shape: PreviewShape }) {
  const spec = getAiPickguardShape(shape);
  const layout = getAiPickupLayout(shape, spec.defaultLayout);
  const maskId = `shape-guide-${shape}`;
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

function ConceptCard({ design, slot, selectedId, shape, layout, previewAttempt, active, onSelect }: { design?: AiDesign; slot: number; selectedId?: string; shape: PreviewShape; layout: PickupLayout; previewAttempt: number; active: boolean; onSelect: (id: string) => void }) {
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
  return <button type="button" className={`${styles.concept} ${selectedId === design?.id && isReady ? styles.selected : ""}`} disabled={!isReady} aria-pressed={isReady && selectedId === design?.id} onClick={() => design && onSelect(design.id)}><span className={styles.conceptImage}>{isReady && thumbnail ? <img src={thumbnail} alt={`${conceptName(slot)} artwork preview`} /> : active || design?.status === "pending" ? <LoaderCircle className={styles.spin} size={25} aria-hidden /> : <span className={styles.placeholderPick} aria-hidden />}</span><span className={styles.conceptTitle}><strong>{conceptName(slot)}</strong>{selectedId === design?.id && isReady && <Check size={16} aria-hidden />}</span><small>{isReady ? selectedId === design?.id ? "Selected" : "Select this design" : design?.status === "failed" ? "Could not finish · continue to retry" : active || design?.status === "pending" ? "Generating…" : "Waiting for your idea"}</small></button>;
}
