"use client";

import { useCallback, useRef, useState } from "react";
import Link from "next/link";

import { DesignGenerator } from "./DesignGenerator";
import { EditorCanvas } from "./EditorCanvas";
import { ExportPanel } from "./ExportPanel";
import { UploadPanel, type PickguardSourceMode } from "./UploadPanel";
import { getTemplateById } from "@/lib/pickguard/templates";
import {
  exportMockupJpg,
  exportPrintablePdf,
  exportSvgPackage,
  exportTransparentPng,
} from "@/lib/pickguard/exporters";
import {
  getInitialStringOverlay,
  getInitialStickerTransform,
  getInitialTransform,
  type PickguardTransform,
  type RenderedStickerTransform,
  type StickerTransform,
  type StringOverlay,
  type UploadedPhoto,
} from "@/lib/pickguard/geometry";
import {
  generateDesigns,
  type GeneratedDesign,
} from "@/lib/pickguard/patternGenerator";

export function PickguardVisualizer() {
  const [photo, setPhoto] = useState<UploadedPhoto | null>(null);
  const [pickguardPhoto, setPickguardPhoto] = useState<UploadedPhoto | null>(
    null,
  );
  const [prompt, setPrompt] = useState("");
  const [designs, setDesigns] = useState<GeneratedDesign[]>([]);
  const [selectedDesignId, setSelectedDesignId] = useState<string | null>(null);
  const [applyGeneratedDesign, setApplyGeneratedDesign] = useState(false);
  const [transform, setTransform] = useState<PickguardTransform>({
    x: 420,
    y: 300,
    scale: 1,
    rotation: 0,
  });
  const [stickerTransform, setStickerTransform] = useState<StickerTransform>({
    x: 420,
    y: 300,
    scale: 1,
    rotation: 0,
  });
  const [stringOverlay, setStringOverlay] = useState<StringOverlay | null>(null);
  const [renderedStickerTransform, setRenderedStickerTransform] =
    useState<RenderedStickerTransform | null>(null);
  const previewStageRef = useRef<HTMLDivElement | null>(null);
  const [pickguardPhotoSourceMode, setPickguardPhotoSourceMode] =
    useState<PickguardSourceMode>("single");
  const [exporting, setExporting] = useState<string | null>(null);

  const template = getTemplateById("strat");
  const selectedDesign =
    designs.find((design) => design.id === selectedDesignId) ?? null;
  const activeDesign =
    applyGeneratedDesign && pickguardPhoto ? selectedDesign : null;

  const handlePreviewStageChange = useCallback((element: HTMLDivElement | null) => {
    previewStageRef.current = element;
  }, []);

  function handlePhotoLoaded(nextPhoto: UploadedPhoto) {
    setPhoto(nextPhoto);
    setTransform(getInitialTransform(nextPhoto));
    setStickerTransform(getInitialStickerTransform(nextPhoto));
    setRenderedStickerTransform(null);
    setStringOverlay({
      ...getInitialStringOverlay(nextPhoto),
      enabled: pickguardPhotoSourceMode === "single",
    });
  }

  function handlePickguardPhotoLoaded(
    nextPhoto: UploadedPhoto,
    sourceMode?: PickguardSourceMode,
  ) {
    setPickguardPhoto(nextPhoto);
    setRenderedStickerTransform(null);
    if (sourceMode) {
      setPickguardPhotoSourceMode(sourceMode);
    }
    if (photo) {
      setStickerTransform(getInitialStickerTransform(photo));
      if (sourceMode) {
        setStringOverlay((currentOverlay) => ({
          ...(currentOverlay ?? getInitialStringOverlay(photo)),
          enabled: sourceMode === "single",
        }));
      }
    }
  }

  function handleGenerateDesigns() {
    const nextDesigns = generateDesigns(prompt);
    setDesigns(nextDesigns);
    setSelectedDesignId(nextDesigns[0]?.id ?? null);
    setApplyGeneratedDesign(true);
  }

  async function runExport(
    key: string,
    exporter: () => Promise<void>,
  ): Promise<void> {
    try {
      setExporting(key);
      await exporter();
    } finally {
      setExporting(null);
    }
  }

  const canExport = Boolean(photo && pickguardPhoto);

  return (
    <main className="visualizer-page">
      <section className="visualizer-hero">
        <p className="eyebrow">GuitarCanvas</p>
        <h1>AI Guitar Pickguard Visualizer</h1>
        <p>
          Upload your guitar photo, try custom pickguard designs, and export
          printable design files.
        </p>
      </section>

      <section className="visualizer-grid" aria-label="Pickguard visualizer">
        <div className="control-stack">
          <UploadPanel
            emptyLabel="Upload guitar photo"
            errorLabel="Please upload a JPG or PNG guitar photo."
            photo={photo}
            replaceLabel="Replace guitar photo"
            title="1. Guitar photo"
            onPhotoLoaded={handlePhotoLoaded}
          />
          <UploadPanel
            allowPickguardSourceMode
            emptyLabel="Upload pickguard photo"
            errorLabel="Please upload a JPG or PNG pickguard photo."
            photo={pickguardPhoto}
            replaceLabel="Replace pickguard photo"
            removeBackground
            title="2. Pickguard photo"
            onPhotoLoaded={handlePickguardPhotoLoaded}
          />
          <DesignGenerator
            applyDesign={applyGeneratedDesign}
            designs={designs}
            prompt={prompt}
            selectedDesignId={selectedDesignId}
            onApplyDesignChange={setApplyGeneratedDesign}
            onGenerate={handleGenerateDesigns}
            onPromptChange={setPrompt}
            onSelectDesign={setSelectedDesignId}
          />
          <ExportPanel
            disabled={!canExport}
            exporting={exporting}
            onExportMockup={() => {
              if (!photo || !pickguardPhoto) return Promise.resolve();
              return runExport("mockup", () =>
                exportMockupJpg({
                  photo,
                  template,
                  pickguardPhoto,
                  previewElement: previewStageRef.current,
                  stickerTransform: renderedStickerTransform ?? stickerTransform,
                  overlayDesign: activeDesign ?? undefined,
                  stringOverlay: stringOverlay ?? undefined,
                }),
              );
            }}
            onExportPdf={() => {
              if (!photo || !pickguardPhoto) return Promise.resolve();
              return runExport("pdf", () =>
                exportPrintablePdf({
                  photo,
                  template,
                  pickguardPhoto,
                  previewElement: previewStageRef.current,
                  stickerTransform: renderedStickerTransform ?? stickerTransform,
                  overlayDesign: activeDesign ?? undefined,
                  stringOverlay: stringOverlay ?? undefined,
                }),
              );
            }}
            onExportPng={() => {
              if (!photo || !pickguardPhoto) return Promise.resolve();
              return runExport("png", () =>
                exportTransparentPng({
                  photo,
                  template,
                  pickguardPhoto,
                  previewElement: previewStageRef.current,
                  stickerTransform: renderedStickerTransform ?? stickerTransform,
                  overlayDesign: activeDesign ?? undefined,
                  stringOverlay: stringOverlay ?? undefined,
                }),
              );
            }}
            onExportSvg={() => {
              if (!photo || !pickguardPhoto) return Promise.resolve();
              return runExport("svg", () =>
                exportSvgPackage({
                  photo,
                  template,
                  pickguardPhoto,
                  previewElement: previewStageRef.current,
                  stickerTransform: renderedStickerTransform ?? stickerTransform,
                  overlayDesign: activeDesign ?? undefined,
                  stringOverlay: stringOverlay ?? undefined,
                }),
              );
            }}
          />
        </div>

        <EditorCanvas
          design={activeDesign}
          photo={photo}
          pickguardPhoto={pickguardPhoto}
          template={template}
          transform={transform}
          stickerTransform={stickerTransform}
          stringOverlay={stringOverlay}
          onPreviewStageChange={handlePreviewStageChange}
          onRenderedStickerTransformChange={setRenderedStickerTransform}
          onTransformChange={setTransform}
          onStickerTransformChange={setStickerTransform}
          onStringOverlayChange={setStringOverlay}
        />
      </section>

      <section className="visualizer-seo" aria-labelledby="pickguard-seo-title">
        <div className="visualizer-seo-copy">
          <p className="eyebrow">Custom pickguard mockups</p>
          <h2 id="pickguard-seo-title">
            Design a custom guitar pickguard before you cut, print, or order one
          </h2>
          <p>
            GuitarCanvas works as a custom guitar pickguard designer for players
            who want to preview artwork, material color, and rough placement on
            a real guitar photo before making the next step.
          </p>
        </div>

        <div className="seo-feature-grid">
          <article className="seo-feature">
            <h3>For Strat mockups</h3>
            <p>
              Use it as a strat pickguard designer when you want to compare
              tortoise, pearloid, paisley, floral, or printed pickguard ideas on
              a Strat-style guitar.
            </p>
          </article>
          <article className="seo-feature">
            <h3>For Telecaster ideas</h3>
            <p>
              Use it as a telecaster pickguard designer by uploading a Tele
              photo and placing your pickguard image in the editor.
            </p>
          </article>
          <article className="seo-feature">
            <h3>Current export support</h3>
            <p>
              Current version exports visual mockups and print references only.
              CNC-ready templates and exact screw-hole cutting accuracy are not
              supported yet.
            </p>
          </article>
        </div>

        <nav className="seo-related-links" aria-label="Related pickguard pages">
          <span>Related pickguard pages</span>
          <Link href="/strat-pickguard-designer">Strat pickguard designer</Link>
          <Link href="/telecaster-pickguard-designer">
            Telecaster pickguard designer
          </Link>
          <Link href="/custom-guitar-pickguard-designer">
            Custom guitar pickguard designer
          </Link>
          <Link href="/guitar-pickguard-visualizer">
            Guitar pickguard visualizer
          </Link>
        </nav>
      </section>
    </main>
  );
}
