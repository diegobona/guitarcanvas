"use client";

import { ChevronDown, Download, ImagePlus, LoaderCircle, RefreshCw, RotateCcw, X } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { DesignPackSamples, designPackSamplePath } from "./DesignPackSamples";
import { InspirationGallery } from "./InspirationGallery";
import { HomeFaq } from "./HomeFaq";
import { MakerGuide } from "./MakerGuide";
import { PaidDesignControls } from "./PaidDesignControls";
import type { PaidDesign } from "@/lib/payments/contracts";
import { LocalGenerationButton } from "./LocalGenerationButton";
import { SampleGuitarStage } from "./SampleGuitarStage";
import { StudioPicker } from "./StudioPicker";
import { EditorCanvas } from "@/components/pickguard/EditorCanvas";
import { defaultArtworkPlacement, designStyles, type AiSession, type ArtworkPlacement, type DesignStyle, type PickupLayout } from "@/lib/ai/contracts";
import { prepareUpload, readAiSession } from "@/lib/ai/client";
import { getArtworkGuard } from "@/lib/ai/artwork";
import { downloadDesignPack, downloadDesignReferencePdf, getMockupDataUrl } from "@/lib/ai/designPack";
import { designPackGenerationSummary, designPackPrice } from "@/lib/ai/offer";
import { getInitialStickerTransform, type RenderedStickerTransform, type StickerTransform, type UploadedPhoto } from "@/lib/pickguard/geometry";
import { aiPickguardShapes, getAiPickguardShape, getAiPickupLayout, normalizeAiPickupLayout, type AiPreviewShape as PreviewShape } from "@/lib/ai/pickguardOptions";
import {
  createInitialSamplePlacements,
  findCalibratedSampleForShape,
  findExactSampleGuitar,
  getSampleGuitar,
  sampleGuitars,
  type SampleGuitarId,
} from "@/lib/ai/sampleGuitars";
import { getTemplateById } from "@/lib/pickguard/templates";
import { pickguardCategories, type PickguardFamily } from "@/lib/seo/pages";
import styles from "./ai-studio.module.css";

type Draft = {
  prompt: string; style: DesignStyle; selectedId: string | null; shape: PreviewShape;
  layout: PickupLayout; leftHanded: boolean; photo: UploadedPhoto | null; reference: UploadedPhoto | null;
  placement: ArtworkPlacement; transform: StickerTransform; revision: string;
};
const initialDraft: Draft = {
  prompt: "", style: "custom", selectedId: null, shape: "strat", layout: "sss", leftHanded: false, photo: null,
  reference: null, placement: defaultArtworkPlacement,
  transform: { x: 0, y: 0, scale: 1, rotation: 0 }, revision: "",
};
const savedDrafts: Partial<Record<PickguardFamily | "all", Draft>> = {};
let savedSession: AiSession | null = null;

const errorText = (error: unknown) => error instanceof Error ? error.message : "Something went wrong. Please try again.";
const designName = (slot: number) => slot === 3 ? "Refined design" : `Design ${slot + 1}`;
const noChange = () => {};
// EditorCanvas requires a template for its separate pattern-overlay mode. AI mode
// passes design=null and draws only the generated transparent pickguard raster.
const unusedPatternTemplate = getTemplateById("strat");

const sampleDemoArtworkUrl = "/samples/design-pack/artwork.webp";
const bodyBackdrops = [
  { id: "studio", label: "Transparent", swatch: "repeating-conic-gradient(#d8ddd2 0 25%, #f5f6ef 0 50%) center / 10px 10px", background: undefined },
  { id: "white", label: "Olympic White", swatch: "#f2eee2", background: "radial-gradient(ellipse at 35% 25%, #fbf8ef 0%, #ede8da 62%, #d8d1c0 100%)" },
  { id: "sunburst", label: "3-Tone Sunburst", swatch: "radial-gradient(circle at 48% 48%, #f2b741 0%, #c6481f 54%, #24130c 100%)", background: "radial-gradient(ellipse at 50% 50%, #f1b948 0%, #dc7e27 36%, #992917 68%, #26110a 100%)" },
  { id: "black", label: "Jet Black", swatch: "#1d2124", background: "radial-gradient(ellipse at 30% 22%, #343a3e 0%, #191d20 55%, #0e1113 100%)" },
  { id: "surf-green", label: "Surf Green", swatch: "#9ac7b6", background: "radial-gradient(ellipse at 34% 24%, #b9dfd0 0%, #93c3b1 58%, #6fa08f 100%)" },
  { id: "cherry", label: "Heritage Cherry", swatch: "#8a2225", background: "radial-gradient(ellipse at 34% 24%, #b33834 0%, #801e20 56%, #451013 100%)" },
] as const;

type BodyBackdropId = (typeof bodyBackdrops)[number]["id"];

export function AiDesignStudio({ family }: { family?: PickguardFamily }) {
  const draftScope = family ?? "all";
  const storageKey = family ? `guitarcanvas-ai-prompt-${family}` : "guitarcanvas-ai-prompt";
  const category = family ? pickguardCategories[family] : undefined;
  const availableShapes = family ? aiPickguardShapes.filter(shape => shape.group === family) : aiPickguardShapes;
  const availableGuitars = family
    ? sampleGuitars.filter(guitar => getAiPickguardShape(guitar.shape).group === family)
    : sampleGuitars;
  const samplePath = designPackSamplePath(family);
  const [draft, setDraft] = useState<Draft>(() => {
    const draft = savedDrafts[draftScope] ?? initialDraft;
    const shape = (availableShapes.find(shape => shape.id === draft.shape) ?? availableShapes[0]).id;
    return { ...draft, shape, layout: normalizeAiPickupLayout(shape, draft.layout) };
  });
  const [session, setSession] = useState<AiSession | null>(() => savedSession);
  const [localArtwork, setLocalArtwork] = useState<{ url: string; previewUrl?: string; filename: string; id: string; prompt: string; style: DesignStyle; paid?: boolean } | null>(null);
  const [localGenerating, setLocalGenerating] = useState(false);
  const [paidGenerating, setPaidGenerating] = useState(false);
  const generating = localGenerating || paidGenerating;
  const [historyOpen, setHistoryOpen] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [guard, setGuard] = useState<UploadedPhoto | null>(null);
  const [guardReadyKey, setGuardReadyKey] = useState("");
  const [guardFailure, setGuardFailure] = useState<{ key: string; message: string } | null>(null);
  const [previewAttempt, setPreviewAttempt] = useState(0);
  const [previewMode, setPreviewMode] = useState<"guard" | "guitar">("guard");
  const [backdropId, setBackdropId] = useState<BodyBackdropId>("studio");
  const [sampleGuitarId, setSampleGuitarId] = useState<SampleGuitarId>(availableGuitars[0].id);
  const [samplePlacements, setSamplePlacements] = useState<Record<SampleGuitarId, ArtworkPlacement>>(createInitialSamplePlacements);
  const [sampleUploadInvite, setSampleUploadInvite] = useState(false);
  const [useUploadedPhoto, setUseUploadedPhoto] = useState(false);
  const [renderedTransform, setRenderedTransform] = useState<RenderedStickerTransform | null>(null);
  const [uploading, setUploading] = useState<"reference" | "guitar" | null>(null);
  const [exportKind, setExportKind] = useState<"zip" | "pdf" | "png" | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const exporting = exportKind !== null;
  const alive = useRef(false);
  const promptEdited = useRef(savedDrafts[draftScope] !== undefined);
  const purchaseDialog = useRef<HTMLDialogElement>(null);
  const refInput = useRef<HTMLInputElement>(null);
  const guitarInput = useRef<HTMLInputElement>(null);
  const localResult = useRef<HTMLElement>(null);
  const revealedArtwork = useRef<string | null>(null);
  const sampleDisclosure = useRef<HTMLDetailsElement>(null);

  const patch = useCallback((values: Partial<Draft>) => {
    if ("prompt" in values || "style" in values) promptEdited.current = true;
    setDraft(previous => {
      const next = { ...previous, ...values };
      savedDrafts[draftScope] = next;
      if ("prompt" in values || "style" in values || (family && ("shape" in values || "layout" in values || "leftHanded" in values))) {
        const { prompt, style, shape, layout, leftHanded } = next;
        try {
          sessionStorage.setItem(storageKey, JSON.stringify(family ? { prompt, style, shape, layout, leftHanded } : { prompt, style }));
        } catch { /* Editing still works when browser storage is unavailable. */ }
      }
      return next;
    });
  }, [draftScope, family, storageKey]);
  const updateSession = useCallback((next: AiSession | null) => {
    savedSession = next;
    if (!alive.current) return;
    setSession(next);
    if (next) {
      setDraft(previous => {
        const first = next.designs.find(design => design.status === "complete");
        const nextDraft = { ...previous, ...(promptEdited.current ? {} : { prompt: next.prompt, style: next.style }), selectedId: previous.selectedId ?? first?.id ?? null };
        savedDrafts[draftScope] = nextDraft;
        return nextDraft;
      });
    }
  }, [draftScope]);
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
        const stored = JSON.parse(sessionStorage.getItem(storageKey) ?? "null");
        if (stored && typeof stored.prompt === "string" && designStyles.some(style => style.id === stored.style)) {
          const shape = family && typeof stored.shape === "string" ? getAiPickguardShape(stored.shape) : undefined;
          const config = shape && shape.id === stored.shape && shape.group === family ? {
            shape: shape.id,
            layout: normalizeAiPickupLayout(shape.id, stored.layout),
            leftHanded: stored.leftHanded === true,
          } : {};
          patch({ ...config, prompt: stored.prompt.slice(0, 1200), style: stored.style });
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
  }, [family, patch, storageKey, updateSession]);

  const hasPending = session?.designs.some(design => design.status === "pending") ?? false;
  useEffect(() => {
    if (!hasPending) return;
    const timer = window.setInterval(() => void refresh(true), 5_000);
    return () => window.clearInterval(timer);
  }, [hasPending, refresh]);

  const selected = session?.designs.find(design => design.id === draft.selectedId && design.status === "complete") ?? session?.designs.find(design => design.status === "complete");
  const selectedShape = getAiPickguardShape(draft.shape);
  const previewUrl = localArtwork?.previewUrl ?? localArtwork?.url ?? (historyOpen ? selected?.previewUrl ?? selected?.imageUrl : sampleDemoArtworkUrl);
  const showingUploadedPhoto = Boolean(useUploadedPhoto && draft.photo);
  const guardPurpose = previewMode === "guitar" && showingUploadedPhoto ? "mockup" : "preview";
  const guardKey = JSON.stringify([previewUrl, draft.shape, draft.layout, draft.placement, guardPurpose, draft.leftHanded]);
  const activeBackdrop = bodyBackdrops.find(item => item.id === backdropId) ?? bodyBackdrops[0];
  const guardReady = Boolean(guard && guardReadyKey === guardKey);
  const guardError = guardFailure?.key === guardKey ? guardFailure.message : null;

  const showLocalArtwork = useCallback((image: Blob, filename: string) => {
    setLocalArtwork({ url: URL.createObjectURL(image), filename, id: crypto.randomUUID(), prompt: draft.prompt, style: draft.style });
    patch({ placement: defaultArtworkPlacement });
    setPreviewMode("guard");
    setRenderedTransform(null);
    setError(null);
    setExportError(null);
  }, [patch, draft.prompt, draft.style, setRenderedTransform]);

  const showPaidArtwork = useCallback((design: PaidDesign) => {
    if (!design.imageUrl) return;
    setLocalArtwork({ url: design.imageUrl, previewUrl: design.previewUrl, filename: `guitarcanvas-${design.id}`, id: design.id, prompt: design.prompt, style: design.style, paid: true });
    patch({ placement: defaultArtworkPlacement });
    setPreviewMode("guard"); setRenderedTransform(null); setExportError(null);
  }, [patch, setRenderedTransform]);

  useEffect(() => {
    if (!localArtwork) return;
    return () => { if (localArtwork.url.startsWith("blob:")) URL.revokeObjectURL(localArtwork.url); };
  }, [localArtwork]);

  function revealLocalResult() {
    const section = localResult.current;
    if (!localArtwork || !section || revealedArtwork.current === localArtwork.url) return;
    revealedArtwork.current = localArtwork.url;
    section.focus({ preventScroll: true });
    section.scrollIntoView({ behavior: "instant", block: "start" });
  }

  useEffect(() => {
    if (!previewUrl) return;
    let current = true;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setGuardFailure(null);
      getArtworkGuard(draft.shape, previewUrl, draft.placement, draft.layout, guardPurpose, controller.signal, draft.leftHanded).then(result => {
        if (current) { setGuard(result); setGuardReadyKey(guardKey); }
      }).catch(failure => { if (current) setGuardFailure({ key: guardKey, message: errorText(failure) }); });
    }, 120);
    return () => { current = false; controller.abort(); window.clearTimeout(timer); };
  }, [previewUrl, draft.shape, draft.layout, draft.placement, draft.leftHanded, guardPurpose, guardKey, previewAttempt]);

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
      else { patch({ photo: image, transform: getInitialStickerTransform(image) }); setRenderedTransform(null); setUseUploadedPhoto(true); setSampleUploadInvite(false); setPreviewMode("guitar"); }
    } catch (failure) { setError(errorText(failure)); }
    finally { setUploading(null); }
  }

  async function download(format: "zip" | "pdf" = "zip") {
    const artworkUrl = localArtwork?.url ?? selected?.imageUrl;
    const designId = localArtwork?.id ?? selected?.id;
    if (!artworkUrl || !designId || !guardReady || exporting || uploading || generating) return;
    setExportKind(format);
    setExportError(null);
    try {
      const exportGuard = await getArtworkGuard(draft.shape, artworkUrl, draft.placement, draft.layout, "export", undefined, draft.leftHanded);
      const mockupGuard = draft.photo ? await getArtworkGuard(draft.shape, artworkUrl, draft.placement, draft.layout, "mockup", undefined, draft.leftHanded) : undefined;
      const mockupDataUrl = draft.photo && mockupGuard ? await getMockupDataUrl({ photo: draft.photo, guard: mockupGuard, stickerTransform: renderedTransform ?? draft.transform }) : undefined;
      const save = format === "pdf" ? downloadDesignReferencePdf : downloadDesignPack;
      await save({ artworkUrl, guard: exportGuard, mockupDataUrl,
        prompt: localArtwork?.prompt ?? session?.prompt ?? draft.prompt, style: localArtwork?.style ?? session?.style ?? draft.style,
        shape: draft.shape, layout: draft.layout, placement: draft.placement, designId,
        revision: !localArtwork && selected?.slot === 3 ? session?.revisionPrompt ?? draft.revision : undefined });
    } catch (failure) { setExportError(errorText(failure)); }
    finally { setExportKind(null); }
  }

  async function downloadLocalGuard() {
    if (!localArtwork || !guardReady || exporting || uploading || generating) return;
    setExportKind("png");
    setExportError(null);
    try {
      const png = await getArtworkGuard(draft.shape, localArtwork.url, draft.placement, draft.layout, "export", undefined, draft.leftHanded);
      const link = document.createElement("a");
      link.href = png.dataUrl;
      link.download = `pickguard-${draft.shape}${draft.leftHanded ? "-left" : ""}-${draft.layout}.png`;
      link.click();
    } catch (failure) { setExportError(errorText(failure)); }
    finally { setExportKind(null); }
  }

  const moveGuard = useCallback((transform: StickerTransform) => patch({ transform }), [patch]);
  const setStage = useCallback(() => {}, []);

  const syncPreviewForConfig = (nextShape: PreviewShape, nextLayout: PickupLayout, nextLeftHanded: boolean) => {
    const exact = findExactSampleGuitar(nextShape, nextLayout, nextLeftHanded);
    if (exact) {
      setSampleGuitarId(exact.id);
      setSampleUploadInvite(false);
      return;
    }
    if (previewMode === "guitar") {
      if (draft.photo) {
        setUseUploadedPhoto(true);
        setSampleUploadInvite(false);
      } else {
        setPreviewMode("guard");
        setSampleUploadInvite(true);
      }
    }
  };

  const openRealGuitarView = () => {
    if (!previewUrl) return;
    if (draft.photo && useUploadedPhoto) {
      setSampleUploadInvite(false);
      setPreviewMode("guitar");
      return;
    }
    const exact = findExactSampleGuitar(draft.shape, draft.layout, draft.leftHanded);
    const calibrated = exact ?? findCalibratedSampleForShape(draft.shape, draft.leftHanded);
    if (calibrated) {
      setSampleGuitarId(calibrated.id);
      setUseUploadedPhoto(false);
      setSampleUploadInvite(false);
      if (draft.shape !== calibrated.shape || draft.layout !== calibrated.layout || draft.leftHanded) {
        patch({ shape: calibrated.shape, layout: calibrated.layout, leftHanded: false });
      }
      setPreviewMode("guitar");
      return;
    }
    if (draft.photo) {
      setUseUploadedPhoto(true);
      setSampleUploadInvite(false);
      setPreviewMode("guitar");
      return;
    }
    setPreviewMode("guard");
    setSampleUploadInvite(true);
  };

  const chooseShape = (shape: PreviewShape) => {
    const nextLayout = normalizeAiPickupLayout(shape, draft.layout);
    patch({ shape, layout: nextLayout });
    syncPreviewForConfig(shape, nextLayout, draft.leftHanded);
    setRenderedTransform(null);
  };

  const chooseLayout = (layout: PickupLayout) => {
    if (layout === draft.layout) return;
    patch({ layout });
    syncPreviewForConfig(draft.shape, layout, draft.leftHanded);
    setRenderedTransform(null);
  };

  const chooseOrientation = (leftHanded: boolean) => {
    if (leftHanded === draft.leftHanded) return;
    patch({ leftHanded });
    syncPreviewForConfig(draft.shape, draft.layout, leftHanded);
    setRenderedTransform(null);
  };

  const selectSampleGuitar = (id: SampleGuitarId) => {
    const next = getSampleGuitar(id);
    setSampleGuitarId(next.id);
    setUseUploadedPhoto(false);
    setSampleUploadInvite(false);
    patch({ shape: next.shape, layout: next.layout, leftHanded: false });
    setPreviewMode("guitar");
    setRenderedTransform(null);
  };

  const updateSamplePlacement = useCallback((id: SampleGuitarId, next: ArtworkPlacement) => {
    setSamplePlacements(prev => ({ ...prev, [id]: next }));
  }, []);

  const resetSamplePlacement = useCallback((id: SampleGuitarId) => {
    const sample = getSampleGuitar(id);
    setSamplePlacements(prev => ({ ...prev, [id]: { ...sample.defaultPlacement } }));
  }, []);

  const refreshDesigns = () => {
    setChecking(true);
    setError(null);
    setPreviewAttempt(value => value + 1);
    void refresh();
  };
  const expiresLabel = session ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(session.expiresAt) : "";
  const localPreview = Boolean(localArtwork);
  const localLanguage = Boolean(localArtwork && !localArtwork.paid);
  const pickupLabel = getAiPickupLayout(draft.shape, draft.layout).label;
  const orientationPrefix = draft.leftHanded ? (localLanguage ? "左手 · " : "Left-handed · ") : "";
  const previewLoading = generating || Boolean(previewUrl && !guardReady && !guardError && (previewMode === "guard" || showingUploadedPhoto));
  const previewNotice = previewLoading && (
    <span className={styles.loading} role="status"><LoaderCircle className={styles.spin} size={18} aria-hidden />
      {paidGenerating ? "Generating your design…" : localGenerating ? "正在生成图案…" : localLanguage ? "正在更新护板预览…" : "Updating preview…"}
    </span>
  );
  const exactSample = findExactSampleGuitar(draft.shape, draft.layout, draft.leftHanded);
  const activeSample = exactSample ?? getSampleGuitar(sampleGuitarId);
  const activeSamplePlacement = samplePlacements[activeSample.id] ?? activeSample.defaultPlacement;

  const artworkPreview = (
    <div className={styles.preview} aria-busy={previewLoading}>
      <input ref={guitarInput} className={styles.fileInput} type="file" accept="image/jpeg,image/png" aria-label="Upload your guitar photo"
        onChange={event => { void upload(event.target.files?.[0], "guitar"); event.currentTarget.value = ""; }} />
      <div className={styles.previewToolbar}>
        <div className={styles.viewTabs} aria-label="Preview view">
          <button type="button" aria-pressed={previewMode === "guard"} onClick={() => { setPreviewMode("guard"); setSampleUploadInvite(false); }}>{localLanguage ? "护板" : "Pickguard"}</button>
          <button type="button" disabled={!previewUrl} aria-pressed={previewMode === "guitar"} onClick={openRealGuitarView}>{localLanguage ? "放到真吉他上" : "On a real guitar"}</button>
        </div>
        <button
          className={styles.changePhoto}
          type="button"
          disabled={Boolean(uploading)}
          title={localLanguage ? "请让手机与琴身平行、从正上方拍摄（避免斜拍）" : "Shoot straight on, parallel to the guitar body (no angled shots)"}
          onClick={() => guitarInput.current?.click()}
        >
          <ImagePlus size={16} aria-hidden />
          {localLanguage
            ? (draft.photo ? "更换吉他照片" : "上传我的吉他照片")
            : uploading === "guitar" ? "Preparing…" : draft.photo ? "Change guitar photo" : "Upload my guitar photo"}
        </button>
      </div>
      {previewMode === "guard" && sampleUploadInvite && (
        <div className={styles.uploadInvite} role="status">
          <p>
            {localLanguage ? (
              <>暂无与 <strong>{orientationPrefix}{selectedShape.label}（{pickupLabel}）</strong> 匹配的校准样琴。请上传你自己的吉他照片查看上琴效果，或切换到已校准样琴：</>
            ) : (
              <>No calibrated sample guitar matches <strong>{orientationPrefix}{selectedShape.label} ({pickupLabel})</strong> yet — upload your own guitar photo to preview it on your instrument:</>
            )}
          </p>
          <div className={styles.uploadInviteActions}>
            <button type="button" className={styles.inviteUploadBtn} disabled={Boolean(uploading)} onClick={() => guitarInput.current?.click()}>
              <ImagePlus size={15} aria-hidden />
              {localLanguage ? "上传我的吉他照片" : "Upload my guitar photo"}
            </button>
            {availableGuitars.map(guitar => (
              <button key={guitar.id} type="button" className={styles.inviteSampleLink} onClick={() => selectSampleGuitar(guitar.id)}>
                {localLanguage ? `试看 ${guitar.label}` : `Try ${guitar.label}`}
              </button>
            ))}
          </div>
        </div>
      )}
      {previewMode === "guard" ? <>
        <div
          className={styles.guardStage}
          style={activeBackdrop.background ? { background: activeBackdrop.background } : undefined}
        >
          {guardReady && guard && <img src={guard.dataUrl} onLoad={localArtwork ? revealLocalResult : undefined}
            alt={localLanguage ? `${selectedShape.label} 护板效果，${pickupLabel}` : `${selected ? designName(selected.slot) : "Design"} on a ${selectedShape.label} pickguard`} />}
          {previewNotice}
        </div>
        <div className={styles.backdropBar}>
          <div className={styles.backdropSwatches} role="group" aria-label={localLanguage ? "试配琴身烤漆底色" : "Preview against guitar body finish"}>
            <span>{localLanguage ? "试配琴身漆色" : "Body finish"}</span>
            {bodyBackdrops.map(item => (
              <button
                key={item.id}
                type="button"
                className={styles.backdropSwatch}
                aria-label={item.label}
                title={item.label}
                aria-pressed={backdropId === item.id}
                style={{ background: item.swatch }}
                onClick={() => setBackdropId(item.id)}
              />
            ))}
          </div>
          <span className={styles.backdropName}>{activeBackdrop.label}</span>
        </div>
        <p className={styles.previewFooter}>
          {localLanguage
            ? "仅供视觉参考：实际护板外轮廓、螺丝孔位及制作尺寸由护板制作者根据原护板核实。"
            : "Visual reference only — final pickguard dimensions, cut paths, and screw holes are verified by your pickguard maker."}
        </p>
      </> : <>
        <div className={styles.sampleGuitarBar} role="group" aria-label={localLanguage ? "选择示例吉他" : "Calibrated sample guitars"}>
          <span>{localLanguage ? "校准样琴" : "Calibrated guitars"}</span>
          {availableGuitars.map(guitar => (
            <button
              key={guitar.id}
              type="button"
              className={styles.sampleGuitarChip}
              aria-pressed={!showingUploadedPhoto && activeSample.id === guitar.id}
              onClick={() => selectSampleGuitar(guitar.id)}
            >
              <img src={guitar.photo.dataUrl} alt="" />
              <span>{guitar.label}</span>
            </button>
          ))}
          {draft.photo && (
            <button
              type="button"
              className={styles.sampleGuitarChip}
              aria-pressed={showingUploadedPhoto}
              onClick={() => { setUseUploadedPhoto(true); setRenderedTransform(null); }}
            >
              <img src={draft.photo.dataUrl} alt="" />
              <span>{localLanguage ? "我的照片" : "My photo"}</span>
            </button>
          )}
        </div>
        {showingUploadedPhoto && draft.photo ? (
          <EditorCanvas photo={draft.photo} pickguardPhoto={guardReady ? guard : null} template={unusedPatternTemplate} design={null}
            transform={draft.transform} stickerTransform={draft.transform} stringOverlay={null}
            onTransformChange={moveGuard} onStickerTransformChange={moveGuard} onStringOverlayChange={noChange}
            onPreviewStageChange={setStage} onRenderedStickerTransformChange={setRenderedTransform}
            onPhotoChange={photo => { patch({ photo }); setRenderedTransform(null); }} />
        ) : (
          <SampleGuitarStage
            guitar={activeSample}
            artworkUrl={previewUrl ?? null}
            placement={activeSamplePlacement}
            localLanguage={localLanguage}
            onPlacementChange={next => updateSamplePlacement(activeSample.id, next)}
            onReset={() => resetSamplePlacement(activeSample.id)}
          />
        )}
        <p className={styles.previewFooter}>
          {showingUploadedPhoto
            ? (localLanguage ? "拖动护板可移动，拖动四角圆点可缩放；对齐时会自动半透明。拍摄建议：手机与琴身平行、正上方拍摄。仅供视觉参考，制作尺寸由制作者核实。" : "Drag the guard to move or pull any corner to resize — it turns translucent while aligning. Shoot straight on, parallel to the body. Visual reference only; your maker verifies final dimensions.")
            : (localLanguage ? "拖动画面、调节缩放或角度可微调图案在护板内的位置（每把样琴独立保存）。仅供视觉参考，实际制作尺寸与孔位由护板制作者核实。" : "Drag on the guitar, scale, or rotate to fine-tune artwork placement (saved per sample guitar). Visual reference only — your pickguard maker verifies final dimensions and holes.")}
        </p>
        {previewNotice}
      </>}
      {guardError && <div className={styles.error} role="alert">{guardError} <button className={styles.textButton} type="button" onClick={() => setPreviewAttempt(value => value + 1)}>{localLanguage ? "重新预览" : "Retry preview"}</button></div>}
    </div>
  );

  return (
    <main className={styles.page}>
      <header className={styles.intro}>
        <h1>Design your custom {category?.guitar ?? "guitar"} pickguard</h1>
        <a className={styles.sampleJump} href={localArtwork ? "#local-sample-files" : "#design-pack-samples"}
          onClick={() => { if (sampleDisclosure.current) sampleDisclosure.current.open = true; }}>See sample files &darr;</a>
        <p>Upload a photo of your guitar, try finishes in the visualizer, and download print-ready artwork files — then take them to any pickguard maker.</p>
      </header>

      <div className={styles.workspace}>
        <aside className={styles.brief} aria-labelledby="brief-title">
          <h2 id="brief-title">Describe your design</h2>
          <fieldset disabled={Boolean(uploading)} className={styles.fields}>
            <label className={styles.label}>AI prompt<textarea id="design-prompt" className={styles.promptArea} maxLength={1200} rows={6} placeholder="Describe the pattern you want: midnight blue, gold Japanese waves, bold flowing lines…" value={draft.prompt} onChange={event => patch({ prompt: event.target.value })} /></label>
            <StudioPicker<DesignStyle>
              label="Style"
              variant="style"
              options={designStyles}
              value={draft.style}
              disabled={Boolean(uploading)}
              onChange={style => patch({ style })}
            />
            <StudioPicker<PreviewShape>
              label="Shape"
              variant="shape"
              options={availableShapes}
              value={draft.shape}
              disabled={Boolean(uploading)}
              onChange={chooseShape}
              renderIcon={shape => <ShapeSilhouette shape={shape} layout={draft.layout} leftHanded={draft.leftHanded} />}
            />
            <StudioPicker<PickupLayout>
              key={draft.shape}
              label="Pickup layout"
              variant="pickup"
              options={selectedShape.layouts}
              value={draft.layout}
              disabled={Boolean(uploading)}
              onChange={chooseLayout}
              renderIcon={layout => <ShapeSilhouette shape={draft.shape} layout={layout} highlightOpenings leftHanded={draft.leftHanded} />}
            />
            <div className={styles.orientationRow}>
              <span>Orientation</span>
              <div className={styles.orientationToggle} role="group" aria-label="Guitar orientation">
                <button type="button" aria-pressed={!draft.leftHanded} onClick={() => chooseOrientation(false)}>Right-handed</button>
                <button type="button" aria-pressed={draft.leftHanded} onClick={() => chooseOrientation(true)}>Left-handed</button>
              </div>
            </div>
            <div className={styles.reference}>
              <input ref={refInput} className={styles.fileInput} type="file" accept="image/jpeg,image/png" aria-label="Upload optional artwork reference" onChange={event => { void upload(event.target.files?.[0], "reference"); event.currentTarget.value = ""; }} />
              {draft.reference ? <div className={styles.uploaded}><img src={draft.reference.dataUrl} alt="Your artwork reference" /><span><strong>Reference</strong><small>{draft.reference.name}</small></span><button type="button" aria-label="Remove artwork reference" onClick={() => patch({ reference: null })}><X size={18} /></button></div> : <button className={styles.referenceButton} type="button" onClick={() => refInput.current?.click()}><ImagePlus size={17} aria-hidden />{uploading === "reference" ? "Preparing…" : "Add reference"}<small>Optional</small></button>}
            </div>
          </fieldset>
          {error && <p className={styles.error} role="alert">{error}</p>}
          <div className={styles.promptActions}>
            <PaidDesignControls prompt={draft.prompt} style={draft.style} referenceDataUrl={draft.reference?.dataUrl}
              disabled={Boolean(uploading) || exporting || generating} onSelected={showPaidArtwork}
              onBusyChange={setPaidGenerating} onUnavailable={requestGeneration} />
            {process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_GUITARCANVAS_LOCAL_AI === "1" ? (
              <LocalGenerationButton prompt={draft.prompt} style={draft.style}
                referenceDataUrl={draft.reference?.dataUrl} disabled={Boolean(uploading) || exporting || paidGenerating}
                onGenerated={showLocalArtwork} onGeneratingChange={setLocalGenerating} />
            ) : null}
          </div>
        </aside>

        <div className={localArtwork ? `${styles.canvasArea} ${styles.resultArea}` : styles.canvasArea}>
          {!localPreview && (
            <section className={styles.demoShowcase} aria-labelledby="demo-preview-heading">
              <ol className={styles.workflowSteps} aria-label="How it works">
                <li>
                  <button type="button" className={styles.stepCard} onClick={() => document.getElementById("design-prompt")?.focus()}>
                    <span className={styles.stepThumb}><img src={`${samplePath}/pickguard.webp`} alt="" /></span>
                    <span>
                      <small>Step 1</small>
                      <strong>Generate pickguard art</strong>
                      <em>{availableShapes.length === 1 ? "Strat shape" : `${availableShapes.length} shapes`} &middot; right or left-handed</em>
                    </span>
                  </button>
                </li>
                <li>
                  <button type="button" className={styles.stepCard} data-active={previewMode === "guitar" ? "true" : undefined} onClick={openRealGuitarView}>
                    <span className={styles.stepThumb}><img src={availableGuitars[0].photo.dataUrl} alt="" /></span>
                    <span>
                      <small>Step 2</small>
                      <strong>Try on a real guitar</strong>
                      <em>{category ? `Calibrated ${category.guitar} or your photo` : "Calibrated Strat & Tele or your photo"}</em>
                    </span>
                  </button>
                </li>
                <li>
                  <a className={styles.stepCard} href="#design-pack-samples">
                    <span className={styles.stepThumb}><img src={`${samplePath}/pdf-2.webp`} alt="" /></span>
                    <span>
                      <small>Step 3</small>
                      <strong>Download print-ready files</strong>
                      <em>Original PNG, cutout &amp; A4 PDF</em>
                    </span>
                  </a>
                </li>
              </ol>
              <header className={styles.resultHeader}>
                <h2 id="demo-preview-heading">Live interactive preview</h2>
                <p>Sample artwork (<em>Afterglow</em>) &middot; {orientationPrefix}{selectedShape.label} &middot; {pickupLabel}</p>
              </header>
              {artworkPreview}
            </section>
          )}
          {localPreview && <section className={styles.generatedResult} ref={localResult} tabIndex={-1} aria-labelledby="local-pickguard-heading">
            <header className={styles.resultHeader}>
              <h2 id="local-pickguard-heading">{localArtwork?.paid ? "Your pickguard design" : "护板预览"}</h2>
              <p>{orientationPrefix}{selectedShape.label} · {pickupLabel}</p>
            </header>
            {artworkPreview}
            {localArtwork && <div aria-busy={exporting}>
              <div className={styles.resultFiles}>
                <button type="button" className={styles.primary} disabled={!guardReady || exporting || localGenerating || Boolean(uploading)} onClick={() => void download("zip")}>
                  {exportKind === "zip" ? <LoaderCircle className={styles.spin} size={16} aria-hidden /> : <Download size={16} aria-hidden />}
                  {localArtwork.paid ? (exportKind === "zip" ? "Preparing ZIP…" : "Download design pack ZIP") : (exportKind === "zip" ? "正在准备 ZIP…" : "下载完整设计包 ZIP")}
                </button>
                <button type="button" className={styles.secondary} disabled={!guardReady || exporting || localGenerating || Boolean(uploading)} onClick={() => void download("pdf")}>
                  {exportKind === "pdf" ? <LoaderCircle className={styles.spin} size={16} aria-hidden /> : <Download size={16} aria-hidden />}
                  {localArtwork.paid ? (exportKind === "pdf" ? "Preparing PDF…" : "Download PDF") : (exportKind === "pdf" ? "正在准备 PDF…" : "下载 PDF")}
                </button>
                <button type="button" className={styles.textButton} disabled={!guardReady || exporting || localGenerating || Boolean(uploading)} onClick={() => void downloadLocalGuard()}>
                  {localArtwork.paid ? (exportKind === "png" ? "Preparing PNG…" : "Download transparent PNG") : (exportKind === "png" ? "正在准备 PNG…" : "下载透明护板 PNG")}
                </button>
                <a className={styles.textButton} href={localArtwork.url} download={localArtwork.filename}>{localArtwork.paid ? "Download original" : "下载原图"}</a>
              </div>
              <p className={styles.downloadContents}>{localArtwork.paid ? `Original artwork, transparent PNG, reference PDF and maker instructions${draft.photo ? ", plus your guitar mockup JPG." : ". Add a guitar photo to include a mockup JPG."}` : <>包含原图、透明护板 PNG、参考 PDF 和说明文件{draft.photo ? "，以及吉他试装 JPG。" : "。上传吉他照片后，还会包含试装 JPG。"}</>}</p>
              <p className={styles.fitNote}>{localArtwork.paid ? "The PDF shows your design and placement. It is not a 1:1 cutting or drilling template." : "PDF 展示图案和护板效果，供打印参考；不是 1:1 裁切或钻孔模板。"}</p>
              {exportError && <p className={styles.error} role="alert">{exportError}</p>}
            </div>}
          </section>}
          {localArtwork && <MakerGuide shape={selectedShape.label} layout={pickupLabel} />}
          {localArtwork ? (
            <details key={localArtwork.url} id="local-sample-files" className={styles.sampleDisclosure} ref={sampleDisclosure}>
              <summary>See sample files <ChevronDown size={16} aria-hidden /></summary>
              <DesignPackSamples family={family} />
            </details>
          ) : <><DesignPackSamples family={family} /><MakerGuide shape={selectedShape.label} layout={pickupLabel} /></>}
          {session && !localPreview && (
            <details className={styles.yourFiles} onToggle={event => setHistoryOpen(event.currentTarget.open)}>
              <summary>Your saved designs <ChevronDown size={16} aria-hidden /></summary>
              {historyOpen && <div className={styles.savedFilesBody}>
                <div className={styles.previewHistory}>
                  {selected && <label className={styles.label}>
                    Saved design
                    <span className={styles.select}>
                      <select value={selected.id} onChange={event => {
                        patch({ selectedId: event.target.value, placement: defaultArtworkPlacement });
                        setRenderedTransform(null);
                      }}>
                        {session.designs.filter(design => design.status === "complete").map(design => (
                          <option key={design.id} value={design.id}>{designName(design.slot)}</option>
                        ))}
                      </select>
                      <ChevronDown size={16} aria-hidden />
                    </span>
                  </label>}
                  <button className={styles.textButton} type="button" disabled={checking} onClick={refreshDesigns}>
                    <RefreshCw size={14} aria-hidden />Refresh
                  </button>
                </div>
                {selected ? artworkPreview : <p className={styles.noSavedFiles}>{hasPending ? "Your previous design is still being prepared." : "No finished designs are available in this session."}</p>}
                <p className={styles.fitNote}>Visual preview · not a 1:1 cutting template.</p>
                {selected && <details className={styles.adjustments}><summary>Position artwork <ChevronDown size={16} aria-hidden /></summary><div className={styles.sliders}>{([
                  ["x", "Move horizontally", -0.5, 0.5, 0.01], ["y", "Move vertically", -0.5, 0.5, 0.01], ["scale", "Artwork size", 1, 3, 0.01], ["rotation", "Artwork rotation", -180, 180, 1],
                ] as const).map(([key, label, min, max, step]) => <label key={key}><span>{label}<output>{key === "rotation" ? `${draft.placement[key]}°` : `${Math.round(draft.placement[key] * 100)}%`}</output></span><input type="range" aria-label={label} min={min} max={max} step={step} value={draft.placement[key]} onChange={event => patch({ placement: { ...draft.placement, [key]: Number(event.target.value) } })} /></label>)}<button className={styles.textButton} type="button" onClick={() => patch({ placement: defaultArtworkPlacement })}><RotateCcw size={14} aria-hidden /> Reset placement</button></div></details>}


                {selected && <div className={styles.downloadBar}>
                  <div className={styles.downloadInfo}><strong>Your design pack</strong><p>Original artwork · transparent PNG · PDF{draft.photo ? " · guitar mockup" : ""}</p></div>
                  <button className={styles.secondary} type="button" disabled={!guardReady || exporting || Boolean(uploading)} onClick={() => void download("pdf")}>{exportKind === "pdf" ? "Preparing PDF…" : "Download PDF"}</button>
                  <button className={styles.primary} type="button" disabled={!guardReady || exporting || Boolean(uploading)} onClick={() => void download()}>{exportKind === "zip" ? <LoaderCircle className={styles.spin} size={17} aria-hidden /> : <Download size={17} aria-hidden />}{exportKind === "zip" ? "Preparing ZIP…" : "Download ZIP"}</button>
                </div>}
                {exportError && <p className={styles.error} role="alert">{exportError}</p>}
                <p className={styles.sessionMeta}>Files available until <time dateTime={new Date(session.expiresAt).toISOString()}>{expiresLabel}</time></p>
              </div>}
            </details>
          )}
        </div>
      </div>
      <dialog ref={purchaseDialog} className={styles.purchaseDialog} aria-labelledby="purchase-title" onClick={event => { if (event.target === event.currentTarget) purchaseDialog.current?.close(); }}>
        <div className={styles.purchaseContent}>
          <button className={styles.purchaseClose} type="button" aria-label="Close purchase details" onClick={() => purchaseDialog.current?.close()}><X size={20} aria-hidden /></button>
          <h2 id="purchase-title">AI design pack</h2>
          <p className={styles.purchasePrice}><strong>{designPackPrice}</strong><span>USD &middot; one-time price</span></p>
          <p>{designPackGenerationSummary} Your chosen design comes with the original artwork, a transparent PNG and a printable reference PDF.</p>
          <a className={styles.offerSamples} href="#design-pack-samples" onClick={() => purchaseDialog.current?.close()}>
            <span className={styles.offerCutout}><img src={`${samplePath}/pickguard.webp`} alt="" /></span>
            <span className={styles.offerPages}><img src={`${samplePath}/pdf-2.webp`} alt="" /></span>
            <strong>View sample files &darr;</strong>
          </a>
          <div className={styles.purchaseActions}><button className={styles.secondary} type="button" onClick={() => purchaseDialog.current?.close()}>Keep editing</button><button className={styles.primary} type="button" onClick={() => window.location.reload()}>Refresh page</button></div>
        </div>
      </dialog>
      <InspirationGallery guitarFamily={family} disabled={generating || exporting || Boolean(uploading)} onChoose={example => {
        const shape = getAiPickguardShape(example.shape);
        patch({ shape: shape.id, layout: shape.defaultLayout, prompt: example.prompt, style: example.style });
        syncPreviewForConfig(shape.id, shape.defaultLayout, draft.leftHanded);
        setRenderedTransform(null);
        document.getElementById("brief-title")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
        document.getElementById("design-prompt")?.focus({ preventScroll: true });
      }} />
      <HomeFaq guitar={category?.guitar} />
      <footer className={styles.scope}>AI-generated digital artwork. Printing and physical pickguards are not included.</footer>
    </main>
  );
}


function ShapeSilhouette({ shape, layout, highlightOpenings = false, leftHanded = false }: {
  shape: PreviewShape;
  layout: PickupLayout;
  highlightOpenings?: boolean;
  leftHanded?: boolean;
}) {
  const spec = getAiPickguardShape(shape);
  const pickup = getAiPickupLayout(shape, layout);
  const maskId = useId();
  const cutoutsId = `${maskId}-cutouts`;
  return (
    <svg viewBox={`0 0 ${spec.width} ${spec.height}`} aria-hidden="true" style={leftHanded ? { transform: "scaleX(-1)" } : undefined}>
      <defs>
        <g id={cutoutsId}>
          {pickup.openings.map(([x, y, width, height, rotation = 0, radius = Math.min(12, height / 2)], index) => (
            <rect key={index} x={x} y={y} width={width} height={height} rx={radius}
              transform={`rotate(${rotation} ${x + width / 2} ${y + height / 2})`} />
          ))}
        </g>
        <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width={spec.width} height={spec.height}>
          <path d={spec.edge} fill="white" />
          <use href={`#${cutoutsId}`} fill="black" />
          {spec.controls.map(([x, y, radius], index) => <circle key={`control-${index}`} cx={x} cy={y} r={radius} fill="black" />)}
          {spec.screws.map(([x, y], index) => <circle key={`screw-${index}`} cx={x} cy={y} r={2.25} fill="black" />)}
        </mask>
      </defs>
      <g mask={`url(#${maskId})`}>
        <rect width={spec.width} height={spec.height} fill="currentColor" />
        {highlightOpenings && <use href={`#${cutoutsId}`} fill="none" stroke="#f3c472" strokeWidth={8} />}
      </g>
    </svg>
  );
}
