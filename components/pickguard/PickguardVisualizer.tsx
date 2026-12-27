"use client";

import Link from "next/link";
import { ArrowDownToLine, ArrowUpRight, Check, ChevronDown, SlidersHorizontal } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { EditorCanvas } from "./EditorCanvas";
import { ExportPanel } from "./ExportPanel";
import { UploadPanel, type PickguardSourceMode } from "./UploadPanel";
import {
  getInitialStickerTransform, getInitialStringOverlay,
  type RenderedStickerTransform, type StickerTransform, type StringOverlay, type UploadedPhoto,
} from "@/lib/pickguard/geometry";
import { getTemplateById } from "@/lib/pickguard/templates";
import { generateDesigns } from "@/lib/pickguard/patternGenerator";
import { finishes, getPreviewGuard, type FinishId, type PreviewShape } from "@/lib/pickguard/previewMaterials";
import { rememberBriefSelection } from "@/lib/pickguard/briefSelection";
import { designPackPrice } from "@/lib/ai/offer";
import {
  exportMockupJpg, exportPrintablePdf, exportSvgPackage, exportTransparentPng,
} from "@/lib/pickguard/exporters";

import "./preview.css";

type StudioSession = {
  mode: "sample" | "own";
  demoFinish: FinishId;
  ownFinish: FinishId;
  shape: PreviewShape;
  photo: UploadedPhoto | null;
  customGuard: UploadedPhoto | null;
  useCustomGuard: boolean;
  useOriginalArtwork: boolean;
  patternId: string | null;
  stickerTransform: StickerTransform;
  stringOverlay: StringOverlay | null;
};

const initialSession: StudioSession = {
  mode: "sample", demoFinish: "tortoise", ownFinish: "tortoise", shape: "strat",
  photo: null, customGuard: null, useCustomGuard: false, useOriginalArtwork: false, patternId: null,
  stickerTransform: { x: 0, y: 0, scale: 1, rotation: 0 }, stringOverlay: null,
};

// Keep the draft in this tab while the visitor reads the design-pack page.
let tabSession: StudioSession | undefined;

const exporters = { mockup: exportMockupJpg, png: exportTransparentPng, pdf: exportPrintablePdf, svg: exportSvgPackage };

export function PickguardVisualizer() {
  const [session, setSession] = useState<StudioSession>(() => tabSession ?? initialSession);
  const [loadedGuard, setLoadedGuard] = useState<{ key: string; photo: UploadedPhoto } | null>(null);
  const [guardError, setGuardError] = useState<string | null>(null);
  const [exportError, setExportError] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);
  const [renderedStickerTransform, setRenderedStickerTransform] = useState<RenderedStickerTransform | null>(null);
  const previewStageRef = useRef<HTMLDivElement | null>(null);
  const { photo, customGuard, shape, stickerTransform, stringOverlay } = session;
  const ownView = session.mode === "own" && Boolean(photo);
  const useCustom = session.useCustomGuard && Boolean(customGuard);
  const patterns = useMemo(() => ownView && useCustom ? generateDesigns("GuitarCanvas") : [], [ownView, useCustom]);
  const chosenId = ownView ? session.ownFinish : session.demoFinish;
  const finish = finishes.find((item) => item.id === chosenId)!;
  const original = ownView && useCustom && session.useOriginalArtwork;
  const selectedPattern = ownView && useCustom && !original ? patterns.find((item) => item.id === session.patternId) : undefined;
  const finishName = original ? "Original artwork" : selectedPattern?.label ?? finish.name;
  const guardKey = shape + "-" + chosenId;
  const pickguardPhoto = useCustom ? customGuard : loadedGuard?.key === guardKey ? loadedGuard.photo : null;
  const template = getTemplateById(shape);
  const packQuery = new URLSearchParams({ finish: finishName });
  if (ownView && !useCustom) packQuery.set("model", shape === "strat" ? "Strat" : "Tele");
  const selection = packQuery.toString();
  useEffect(() => { rememberBriefSelection(selection); }, [selection]);

  useEffect(() => { tabSession = session; }, [session]);

  useEffect(() => {
    if (!ownView || useCustom) return;
    let current = true;
    getPreviewGuard(shape, chosenId).then((photo) => {
      if (current) setLoadedGuard({ key: guardKey, photo });
    }).catch(() => {
      if (current) setGuardError(guardKey);
    });
    return () => { current = false; };
  }, [shape, chosenId, guardKey, ownView, useCustom]);

  const patch = useCallback((next: Partial<StudioSession>) => {
    setSession((previous) => ({ ...previous, ...next }));
  }, []);
  const moveSticker = useCallback((value: StickerTransform) => patch({ stickerTransform: value }), [patch]);
  const moveStrings = useCallback((value: StringOverlay) => patch({ stringOverlay: value }), [patch]);
  const setPreviewStage = useCallback((element: HTMLDivElement | null) => {
    previewStageRef.current = element;
  }, []);

  function handleGuitar(nextPhoto: UploadedPhoto) {
    const newProject = !photo;
    const requestedShape = new URLSearchParams(window.location.search).get("intent");
    patch({
      mode: "own", photo: nextPhoto, ownFinish: ownView ? session.ownFinish : session.demoFinish,
      shape: newProject && requestedShape === "telecaster" ? "tele" : shape,
      stickerTransform: getInitialStickerTransform(nextPhoto),
      stringOverlay: { ...getInitialStringOverlay(nextPhoto), enabled: useCustom && Boolean(stringOverlay?.enabled) },
    });
    setRenderedStickerTransform(null);
  }

  function handleCustomGuard(nextPhoto: UploadedPhoto, sourceMode?: PickguardSourceMode) {
    if (!photo) return;
    patch({
      customGuard: nextPhoto, useCustomGuard: true, useOriginalArtwork: true, patternId: null,
      stringOverlay: { ...(stringOverlay ?? getInitialStringOverlay(photo)), enabled: sourceMode === "single" },
    });
    setRenderedStickerTransform(null);
  }

  const overlayDesign = selectedPattern ?? (ownView && useCustom && !original ? {
    imageDataUrl: "/images/studio/swatch-" + chosenId + ".webp",
  } : undefined);

  async function download(kind: keyof typeof exporters) {
    if (!photo || !pickguardPhoto || exporting) return;
    setExporting(kind);
    setExportError(false);
    try {
      await exporters[kind]({
        photo, pickguardPhoto, template,
        stickerTransform: renderedStickerTransform ?? stickerTransform,
        previewElement: previewStageRef.current,
        overlayDesign, stringOverlay: useCustom ? stringOverlay ?? undefined : undefined,
      });
    } catch {
      setExportError(true);
    } finally {
      setExporting(null);
    }
  }

  return (
    <section className="gc-studio" id="preview" aria-label="Free pickguard preview">
      <div className="gc-studio-layout">
        <div className="gc-studio-visual">
          <div className="gc-stage-top">
            <span className="gc-live"><i aria-hidden />Live preview</span>
            {photo ? (
              <div className="gc-mode-group" aria-label="Preview guitar">
                <button type="button" aria-pressed={!ownView} onClick={() => patch({ mode: "sample" })}>Sample</button>
                <button type="button" aria-pressed={ownView} onClick={() => patch({ mode: "own" })}>My guitar</button>
              </div>
            ) : <span>Sample guitar</span>}
          </div>
          {ownView && photo ? (
            <EditorCanvas
              design={overlayDesign ?? null}
              photo={photo}
              pickguardPhoto={pickguardPhoto}
              template={template}
              transform={stickerTransform}
              stickerTransform={stickerTransform}
              stringOverlay={useCustom ? stringOverlay : null}
              onTransformChange={moveSticker}
              onPreviewStageChange={setPreviewStage}
              onRenderedStickerTransformChange={setRenderedStickerTransform}
              onStickerTransformChange={moveSticker}
              onStringOverlayChange={moveStrings}
            />
          ) : (
            <div className="gc-demo-image">
              <img width="960" height="720" fetchPriority="high"
                src={"/images/studio/" + chosenId + ".webp"}
                alt={"Burgundy double-cutaway guitar with a " + finish.name.toLowerCase() + " pickguard"}
              />
            </div>
          )}
          <div className="gc-stage-bottom">
            <div aria-live="polite">
              <strong>{finishName}</strong>
              <span>{ownView ? "Your guitar" : "Studio sample"} · {ownView ? (useCustom ? "Custom shape" : shape === "strat" ? "Strat shape" : "Tele shape") : "Double-cutaway"}</span>
            </div>
            {ownView ? (
              <button className="gc-save" type="button" disabled={!pickguardPhoto || Boolean(exporting)} onClick={() => void download("mockup")}>
                <ArrowDownToLine size={16} aria-hidden />{exporting === "mockup" ? "Saving…" : "Save preview"}
              </button>
            ) : (
              <a className="gc-save" href={"/images/studio/" + chosenId + ".webp"} download={"GuitarCanvas-" + chosenId + ".webp"}>
                <ArrowDownToLine size={16} aria-hidden />Save preview
              </a>
            )}
          </div>
          {ownView && guardError === guardKey && !pickguardPhoto && <p role="alert">This finish could not load. Select another finish or reload the page.</p>}
          {exportError && <p role="alert">The preview could not be saved. Please try again.</p>}
        </div>
        <div className="gc-studio-options">
          <div className="gc-finish-heading"><SlidersHorizontal size={18} aria-hidden /><h2>Pickguard finish</h2></div>
          <div className="gc-finishes" role="group" aria-label="Pickguard finishes">
            {finishes.map(({ id, name }) => {
              const selected = !original && !selectedPattern && id === chosenId;
              return (
                <button type="button" key={id} aria-pressed={selected} className="gc-finish"
                  onClick={() => patch(ownView ? { ownFinish: id, useOriginalArtwork: false, patternId: null } : { demoFinish: id })}>
                  <span className="gc-swatch" style={{backgroundImage: "url(/images/studio/swatch-" + id + ".webp)"}}>
                    {selected && <i><Check size={12} strokeWidth={3} aria-hidden /></i>}
                  </span>
                  <span>{name}</span>
                </button>
              );
            })}
          </div>
          {ownView && useCustom && <label className="gc-shape-select">Artwork
            <select value={original ? "original" : selectedPattern?.id ?? "finish"} onChange={(event) => {
              const value = event.target.value;
              patch({ useOriginalArtwork: value === "original", patternId: value.startsWith("local-") ? value : null });
            }}>
              <option value="original">Original artwork</option>
              <option value="finish">Selected finish</option>
              {patterns.map((pattern) => <option key={pattern.id} value={pattern.id}>{pattern.label}</option>)}
            </select>
          </label>}
          {ownView && <label className="gc-shape-select">Pickguard shape
            <select value={useCustom ? "custom" : shape} onChange={(event) => {
              const value = event.target.value;
              patch(value === "custom" ? { useCustomGuard: true } : { shape: value as PreviewShape, useCustomGuard: false });
            }}>
              <option value="strat">Strat-style</option>
              <option value="tele">Tele-style</option>
              {customGuard && <option value="custom">Uploaded pickguard</option>}
            </select>
          </label>}
          <div className="gc-guitar-upload">
            <UploadPanel
              title="Try it on your guitar"
              emptyLabel="Upload guitar photo" replaceLabel="Change guitar photo"
              errorLabel="Choose a JPG or PNG guitar photo."
              photo={photo} onPhotoLoaded={handleGuitar}
            />
            <p className="gc-help">{ownView ? "Drag the guard into place, then adjust its size and angle." : "Use a front-facing JPG or PNG. Your photo stays in this browser."}</p>
          </div>
          <Link className="gc-pack-link" href={"/?" + selection + "#design-pack-samples"}>Create AI artwork · From {designPackPrice} <ArrowUpRight size={16} aria-hidden /></Link>
        </div>
      </div>
      {ownView && <details className="gc-extra-tools">
        <summary>Custom pickguard &amp; export options <ChevronDown size={16} aria-hidden /></summary>
        <div className="gc-extra-grid">
          <UploadPanel allowPickguardSourceMode removeBackground title="Use your own pickguard"
            emptyLabel="Upload pickguard photo" errorLabel="Choose a JPG or PNG pickguard photo."
            photo={customGuard} replaceLabel="Change pickguard photo" onPhotoLoaded={handleCustomGuard}
          />
          <ExportPanel disabled={!pickguardPhoto} exporting={exporting}
            onExportMockup={() => download("mockup")} onExportPng={() => download("png")}
            onExportPdf={() => download("pdf")} onExportSvg={() => download("svg")} />
        </div>
      </details>}
    </section>
  );
}
