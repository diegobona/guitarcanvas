"use client";

import { Crop, RotateCcw, ZoomIn } from "lucide-react";
import {
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  clampStringGuidePoint,
  getContainedPhotoFrame,
  getInitialStringOverlay,
  getPickguardBaseSize,
  getInitialStickerTransform,
  getStickerBaseSize,
  type Point,
  type PickguardTransform,
  type RenderedStickerTransform,
  type StickerTransform,
  type StringOverlay,
  type UploadedPhoto,
} from "@/lib/pickguard/geometry";
import type { GeneratedDesign } from "@/lib/pickguard/patternGenerator";
import { parseViewBox, type PickguardTemplate } from "@/lib/pickguard/templates";

type EditorCanvasProps = {
  photo: UploadedPhoto | null;
  pickguardPhoto: UploadedPhoto | null;
  template: PickguardTemplate;
  design: Pick<GeneratedDesign, "imageDataUrl"> | null;
  transform: PickguardTransform;
  stickerTransform: StickerTransform;
  stringOverlay: StringOverlay | null;
  onTransformChange: (transform: PickguardTransform) => void;
  onPreviewStageChange: (element: HTMLDivElement | null) => void;
  onRenderedStickerTransformChange: (transform: RenderedStickerTransform | null) => void;
  onStickerTransformChange: (transform: StickerTransform) => void;
  onStringOverlayChange: (overlay: StringOverlay) => void;
  onPhotoChange?: (photo: UploadedPhoto) => void;
};

type DragState = {
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startTransform: PickguardTransform;
};

type ResizeState = {
  pointerId: number;
  centerX: number;
  centerY: number;
  startDistance: number;
  startTransform: StickerTransform;
};

type PanState = {
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startPan: Point;
};

type StringDragState = {
  pointerId: number;
  handle: "start" | "end";
};

export function EditorCanvas({
  photo,
  pickguardPhoto,
  template,
  design,
  transform,
  stickerTransform,
  stringOverlay,
  onTransformChange,
  onPreviewStageChange,
  onRenderedStickerTransformChange,
  onStickerTransformChange,
  onStringOverlayChange,
  onPhotoChange,
}: EditorCanvasProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const stickerOverlayRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const resizeRef = useRef<ResizeState | null>(null);
  const panRef = useRef<PanState | null>(null);
  const stringDragRef = useRef<StringDragState | null>(null);
  const [stageSize, setStageSize] = useState({ width: 900, height: 900 });
  const [interacting, setInteracting] = useState(false);
  const [viewState, setViewState] = useState<{
    photoUrl: string | undefined;
    zoom: number;
    pan: Point;
  }>({
    photoUrl: photo?.dataUrl,
    zoom: 1,
    pan: { x: 0, y: 0 },
  });
  const [cropping, setCropping] = useState(false);

  const viewZoom = viewState.photoUrl === photo?.dataUrl ? viewState.zoom : 1;
  const viewPan =
    viewState.photoUrl === photo?.dataUrl ? viewState.pan : { x: 0, y: 0 };

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect?.width && rect.height) {
        setStageSize({ width: rect.width, height: rect.height });
      }
    });
    observer.observe(stage);

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    onPreviewStageChange(stageRef.current);

    return () => onPreviewStageChange(null);
  }, [photo, onPreviewStageChange]);

  const photoFrame = useMemo(
    () => (photo ? getContainedPhotoFrame(stageSize, photo) : null),
    [photo, stageSize],
  );
  const ratio = photoFrame?.ratio ?? 1;
  const base = useMemo(
    () => (photo ? getPickguardBaseSize(template, photo) : null),
    [photo, template],
  );
  const stickerBase = useMemo(
    () =>
      photo && pickguardPhoto
        ? getStickerBaseSize(pickguardPhoto, photo)
        : null,
    [photo, pickguardPhoto],
  );
  const viewBox = parseViewBox(template.viewBox);
  const clipId = `editor-clip-${template.id}`;

  useLayoutEffect(() => {
    if (!photo || !pickguardPhoto || !photoFrame) {
      onRenderedStickerTransformChange(null);
      return;
    }

    const frameId = window.requestAnimationFrame(() => {
      const stickerElement = stickerOverlayRef.current;

      if (!stickerElement) {
        onRenderedStickerTransformChange(null);
        return;
      }

      const leftPx = getCssPixel(stickerElement, "left");
      const topPx = getCssPixel(stickerElement, "top");
      const widthPx = getCssPixel(stickerElement, "width");
      const heightPx = getCssPixel(stickerElement, "height");

      if (
        leftPx === null ||
        topPx === null ||
        widthPx === null ||
        heightPx === null
      ) {
        onRenderedStickerTransformChange(null);
        return;
      }

      onRenderedStickerTransformChange({
        ...stickerTransform,
        x: (leftPx - photoFrame.x) / photoFrame.ratio,
        y: (topPx - photoFrame.y) / photoFrame.ratio,
        width: widthPx / photoFrame.ratio,
        height: heightPx / photoFrame.ratio,
      });
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [
    photo,
    photoFrame,
    pickguardPhoto,
    stickerTransform,
    onRenderedStickerTransformChange,
  ]);

  useEffect(() => {
    if (!photo || !stringOverlay) return;

    const hasOldEndpoint =
      !("extension" in stringOverlay) ||
      stringOverlay.end.y > photo.height * 0.46;

    if (!hasOldEndpoint) return;

    const initial = getInitialStringOverlay(photo);
    onStringOverlayChange({
      ...stringOverlay,
      start: initial.start,
      end: initial.end,
      extension: initial.extension,
    });
  }, [photo, stringOverlay, onStringOverlayChange]);

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!photo) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setInteracting(true);
    dragRef.current = {
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startTransform: transform,
    };
  }

  function handleStickerPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!photo) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setInteracting(true);
    dragRef.current = {
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startTransform: stickerTransform,
    };
  }

  function handleCornerPointerDown(event: ReactPointerEvent<HTMLSpanElement>) {
    const overlay = stickerOverlayRef.current;
    if (!photo || !overlay) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const rect = overlay.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const startDistance = Math.max(12, Math.hypot(event.clientX - centerX, event.clientY - centerY));
    setInteracting(true);
    resizeRef.current = {
      pointerId: event.pointerId,
      centerX,
      centerY,
      startDistance,
      startTransform: stickerTransform,
    };
  }

  function handleCornerPointerMove(event: ReactPointerEvent<HTMLSpanElement>) {
    const resize = resizeRef.current;
    if (!photo || !resize || resize.pointerId !== event.pointerId) return;
    event.stopPropagation();
    const maxScale = stickerBase ? Math.max(2.5, photo.width / stickerBase.width) : 2.5;
    const currentDistance = Math.hypot(event.clientX - resize.centerX, event.clientY - resize.centerY);
    const nextScale = clamp(resize.startTransform.scale * (currentDistance / resize.startDistance), 0.1, maxScale);
    onStickerTransformChange({
      ...resize.startTransform,
      scale: Math.round(nextScale * 100) / 100,
    });
  }

  function stopCornerResize(event: ReactPointerEvent<HTMLSpanElement>) {
    if (resizeRef.current?.pointerId === event.pointerId) {
      resizeRef.current = null;
      setInteracting(false);
    }
  }

  function clampPan(pan: Point, zoom: number): Point {
    const maxPanX = (stageSize.width * (zoom - 1)) / 2;
    const maxPanY = (stageSize.height * (zoom - 1)) / 2;
    return {
      x: clamp(pan.x, -maxPanX, maxPanX),
      y: clamp(pan.y, -maxPanY, maxPanY),
    };
  }

  function updateZoom(nextZoom: number) {
    const clampedZoom = Math.round(clamp(nextZoom, 1, 3) * 100) / 100;
    setViewState((previous) => {
      const currentPan =
        previous.photoUrl === photo?.dataUrl ? previous.pan : { x: 0, y: 0 };
      return {
        photoUrl: photo?.dataUrl,
        zoom: clampedZoom,
        pan:
          clampedZoom <= 1
            ? { x: 0, y: 0 }
            : clampPan(currentPan, clampedZoom),
      };
    });
  }

  function handleStagePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!photo || viewZoom <= 1) return;
    if ((event.target as HTMLElement).closest(".zoom-hud, .pickguard-photo-overlay, .pickguard-overlay, .string-handle")) {
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    panRef.current = {
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startPan: viewPan,
    };
  }

  function handleStagePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const pan = panRef.current;
    if (pan && pan.pointerId === event.pointerId) {
      setViewState({
        photoUrl: photo?.dataUrl,
        zoom: viewZoom,
        pan: clampPan(
          {
            x: pan.startPan.x + (event.clientX - pan.startClientX),
            y: pan.startPan.y + (event.clientY - pan.startClientY),
          },
          viewZoom,
        ),
      });
      return;
    }
    handleStringPointerMove(event);
  }

  function handleStagePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (panRef.current?.pointerId === event.pointerId) {
      panRef.current = null;
    }
    stopStringDrag(event);
  }

  async function cropToCurrentView() {
    if (!photo || !photoFrame || !onPhotoChange || viewZoom <= 1 || cropping) return;
    setCropping(true);
    try {
      const cx = stageSize.width / 2;
      const cy = stageSize.height / 2;
      const vxMin = cx + (0 - cx - viewPan.x) / viewZoom;
      const vxMax = cx + (stageSize.width - cx - viewPan.x) / viewZoom;
      const vyMin = cy + (0 - cy - viewPan.y) / viewZoom;
      const vyMax = cy + (stageSize.height - cy - viewPan.y) / viewZoom;

      const pxMin = Math.floor(clamp((vxMin - photoFrame.x) / photoFrame.ratio, 0, photo.width));
      const pxMax = Math.ceil(clamp((vxMax - photoFrame.x) / photoFrame.ratio, 0, photo.width));
      const pyMin = Math.floor(clamp((vyMin - photoFrame.y) / photoFrame.ratio, 0, photo.height));
      const pyMax = Math.ceil(clamp((vyMax - photoFrame.y) / photoFrame.ratio, 0, photo.height));
      const cropW = pxMax - pxMin;
      const cropH = pyMax - pyMin;
      if (cropW < 40 || cropH < 40) return;

      const image = new Image();
      image.src = photo.dataUrl;
      await image.decode();

      const canvas = document.createElement("canvas");
      canvas.width = cropW;
      canvas.height = cropH;
      const context = canvas.getContext("2d");
      if (!context) return;
      context.drawImage(image, pxMin, pyMin, cropW, cropH, 0, 0, cropW, cropH);

      const nextPhoto: UploadedPhoto = {
        dataUrl: canvas.toDataURL("image/jpeg", 0.94),
        name: photo.name,
        width: cropW,
        height: cropH,
      };
      if (pickguardPhoto && stickerBase) {
        const nextStickerBase = getStickerBaseSize(pickguardPhoto, nextPhoto);
        const nextScale = clamp(
          stickerTransform.scale * (stickerBase.width / nextStickerBase.width),
          0.1,
          Math.max(2.5, nextPhoto.width / nextStickerBase.width),
        );
        onStickerTransformChange({
          ...stickerTransform,
          x: clamp(stickerTransform.x - pxMin, 0, cropW),
          y: clamp(stickerTransform.y - pyMin, 0, cropH),
          scale: Math.round(nextScale * 100) / 100,
        });
      }
      setViewState({
        photoUrl: nextPhoto.dataUrl,
        zoom: 1,
        pan: { x: 0, y: 0 },
      });
      onPhotoChange(nextPhoto);
    } finally {
      setCropping(false);
    }
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!photo || !drag || drag.pointerId !== event.pointerId) return;

    const dx = (event.clientX - drag.startClientX) / (ratio * viewZoom);
    const dy = (event.clientY - drag.startClientY) / (ratio * viewZoom);
    onTransformChange({
      ...drag.startTransform,
      x: drag.startTransform.x + dx,
      y: drag.startTransform.y + dy,
    });
  }

  function handleStickerPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!photo || !drag || drag.pointerId !== event.pointerId) return;

    const dx = (event.clientX - drag.startClientX) / (ratio * viewZoom);
    const dy = (event.clientY - drag.startClientY) / (ratio * viewZoom);
    onStickerTransformChange({
      ...drag.startTransform,
      x: drag.startTransform.x + dx,
      y: drag.startTransform.y + dy,
    });
  }

  function stopDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null;
      setInteracting(false);
    }
  }

  function toPhotoPoint(clientX: number, clientY: number): Point | null {
    const stage = stageRef.current;
    if (!photo || !stage || !photoFrame) return null;
    const rect = stage.getBoundingClientRect();

    return {
      x: clamp((clientX - rect.left - photoFrame.x) / ratio, 0, photo.width),
      y: clamp((clientY - rect.top - photoFrame.y) / ratio, 0, photo.height),
    };
  }

  function toStringGuidePoint(clientX: number, clientY: number): Point | null {
    const point = toPhotoPoint(clientX, clientY);
    if (!photo || !point) return null;

    return clampStringGuidePoint(photo, point);
  }

  function handleStringPointerDown(
    event: ReactPointerEvent<HTMLButtonElement>,
    handle: "start" | "end",
  ) {
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    stringDragRef.current = { pointerId: event.pointerId, handle };
  }

  function handleStringPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = stringDragRef.current;
    if (!drag || !stringOverlay || drag.pointerId !== event.pointerId) return;
    const nextPoint = toStringGuidePoint(event.clientX, event.clientY);
    if (!nextPoint) return;

    onStringOverlayChange({
      ...stringOverlay,
      [drag.handle]: nextPoint,
    });
  }

  function stopStringDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (stringDragRef.current?.pointerId === event.pointerId) {
      stringDragRef.current = null;
    }
  }

  return (
    <section className="editor-panel" aria-label="Pickguard preview editor">
      <div className="stage-wrap">
        {photo ? (
          <div
            className="editor-stage"
            data-zoomed={viewZoom > 1 ? "true" : undefined}
            ref={stageRef}
            style={{ aspectRatio: `${photo.width} / ${photo.height}` }}
            onPointerDown={handleStagePointerDown}
            onPointerCancel={handleStagePointerUp}
            onPointerMove={handleStagePointerMove}
            onPointerUp={handleStagePointerUp}
          >
            <div
              className="editor-viewport"
              style={{
                transform: `translate(${viewPan.x}px, ${viewPan.y}px) scale(${viewZoom})`,
              }}
            >
            <img
              alt="Uploaded guitar"
              className="photo-layer"
              draggable={false}
              src={photo.dataUrl}
            />
            {pickguardPhoto && stickerBase && photoFrame ? (
              <div
                className="pickguard-photo-overlay"
                data-interacting={interacting ? "true" : undefined}
                ref={stickerOverlayRef}
                role="button"
                aria-label="Move pickguard with the arrow keys"
                tabIndex={0}
                style={{
                  left: photoFrame.x + stickerTransform.x * ratio,
                  top: photoFrame.y + stickerTransform.y * ratio,
                  width: stickerBase.width * ratio,
                  height: stickerBase.height * ratio,
                  transform: `translate(-50%, -50%) rotate(${stickerTransform.rotation}deg) scale(${stickerTransform.scale})`,
                }}
                onPointerCancel={stopDrag}
                onKeyDown={(event) => {
                  const step = (event.shiftKey ? 10 : 1) / ratio;
                  const deltas: Record<string, [number, number]> = {
                    ArrowLeft: [-step, 0], ArrowRight: [step, 0],
                    ArrowUp: [0, -step], ArrowDown: [0, step],
                  };
                  const delta = deltas[event.key];
                  if (!delta) return;
                  event.preventDefault();
                  onStickerTransformChange({
                    ...stickerTransform,
                    x: clamp(stickerTransform.x + delta[0], 0, photo.width),
                    y: clamp(stickerTransform.y + delta[1], 0, photo.height),
                  });
                }}
                onPointerDown={handleStickerPointerDown}
                onPointerMove={handleStickerPointerMove}
                onPointerUp={stopDrag}
              >
                <img
                  alt="Uploaded pickguard"
                  draggable={false}
                  src={pickguardPhoto.dataUrl}
                />
                {design ? (
                  <img
                    alt=""
                    className="pickguard-pattern-fill"
                    draggable={false}
                    style={{
                      WebkitMaskImage: `url(${pickguardPhoto.dataUrl})`,
                      WebkitMaskPosition: "center",
                      WebkitMaskRepeat: "no-repeat",
                      WebkitMaskSize: "100% 100%",
                      maskImage: `url(${pickguardPhoto.dataUrl})`,
                      maskPosition: "center",
                      maskRepeat: "no-repeat",
                      maskSize: "100% 100%",
                    }}
                    src={design.imageDataUrl}
                  />
                ) : null}
                <span
                  aria-hidden="true"
                  className="pickguard-sheen"
                  style={{
                    WebkitMaskImage: `url(${pickguardPhoto.dataUrl})`,
                    WebkitMaskPosition: "center",
                    WebkitMaskRepeat: "no-repeat",
                    WebkitMaskSize: "100% 100%",
                    maskImage: `url(${pickguardPhoto.dataUrl})`,
                    maskPosition: "center",
                    maskRepeat: "no-repeat",
                    maskSize: "100% 100%",
                  }}
                />
                {(["nw", "ne", "sw", "se"] as const).map((corner) => (
                  <span
                    key={corner}
                    className={`transform-handle handle-${corner}`}
                    onPointerDown={handleCornerPointerDown}
                    onPointerMove={handleCornerPointerMove}
                    onPointerUp={stopCornerResize}
                    onPointerCancel={stopCornerResize}
                  />
                ))}
              </div>
            ) : null}
            {design && base && !pickguardPhoto && photoFrame ? (
              <div
                className="pickguard-overlay"
                data-interacting={interacting ? "true" : undefined}
                role="button"
                tabIndex={0}
                style={{
                  left: photoFrame.x + transform.x * ratio,
                  top: photoFrame.y + transform.y * ratio,
                  width: base.width * ratio,
                  height: base.height * ratio,
                  transform: `translate(-50%, -50%) rotate(${transform.rotation}deg) scale(${transform.scale})`,
                }}
                onPointerCancel={stopDrag}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={stopDrag}
              >
                <svg viewBox={template.viewBox} aria-hidden>
                  <defs>
                    <clipPath id={clipId}>
                      <path d={template.outerPath} />
                    </clipPath>
                  </defs>
                  <image
                    clipPath={`url(#${clipId})`}
                    height={viewBox.height}
                    href={design.imageDataUrl}
                    preserveAspectRatio="xMidYMid slice"
                    width={viewBox.width}
                    x={viewBox.minX}
                    y={viewBox.minY}
                  />
                  <path
                    d={template.outerPath}
                    fill="none"
                    stroke="rgba(255,255,255,0.9)"
                    strokeWidth="8"
                  />
                  {template.holes.map((hole, index) => (
                    <circle
                      cx={hole.x}
                      cy={hole.y}
                      fill="rgba(255,255,255,0.64)"
                      key={`${hole.x}-${hole.y}-${index}`}
                      r={hole.r}
                      stroke="#111"
                      strokeWidth="5"
                    />
                  ))}
                </svg>
                <span className="transform-handle handle-nw" />
                <span className="transform-handle handle-ne" />
                <span className="transform-handle handle-sw" />
                <span className="transform-handle handle-se" />
              </div>
            ) : null}
            {pickguardPhoto && stringOverlay?.enabled && photoFrame ? (
              <StringOverlayLayer
                frame={photoFrame}
                overlay={stringOverlay}
                onHandlePointerDown={handleStringPointerDown}
              />
            ) : null}
            </div>
            <div className="zoom-hud" role="group" aria-label="Zoom guitar photo">
              <ZoomIn size={14} className="zoom-icon" aria-hidden />
              <input
                aria-label="Zoom guitar photo"
                className="zoom-slider"
                max="3"
                min="1"
                step="0.01"
                type="range"
                value={viewZoom}
                onChange={(event) => updateZoom(Number(event.target.value))}
              />
              <button type="button" className="zoom-level" aria-label="Reset zoom" title="Reset zoom" onClick={() => updateZoom(1)}>
                {Math.round(viewZoom * 100)}%
              </button>
              {viewZoom > 1 && onPhotoChange && (
                <button type="button" className="crop-view-btn" disabled={cropping} onClick={() => void cropToCurrentView()}>
                  <Crop size={14} aria-hidden />
                  {cropping ? "Cropping…" : "Crop to view"}
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="empty-stage">
            <div>
              <h2>Upload a guitar photo to start</h2>
              <p className="helper-text">
                The selected pickguard design will appear here for manual
                alignment.
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="editor-controls">
        <label className="field">
          <span>Scale pickguard</span>
          <input
            disabled={!photo || !pickguardPhoto}
            max={photo && stickerBase ? Math.max(2.5, photo.width / stickerBase.width) : 2.5}
            min="0.1"
            step="0.01"
            type="range"
            value={pickguardPhoto ? stickerTransform.scale : transform.scale}
            onPointerDown={() => setInteracting(true)}
            onPointerUp={() => setInteracting(false)}
            onPointerCancel={() => setInteracting(false)}
            onBlur={() => setInteracting(false)}
            onChange={(event) =>
              onStickerTransformChange({
                ...stickerTransform,
                scale: Number(event.target.value),
              })
            }
          />
        </label>
        <label className="field">
          <span>Rotate pickguard</span>
          <input
            disabled={!photo || !pickguardPhoto}
            max="180"
            min="-180"
            step="1"
            type="range"
            value={pickguardPhoto ? stickerTransform.rotation : transform.rotation}
            onPointerDown={() => setInteracting(true)}
            onPointerUp={() => setInteracting(false)}
            onPointerCancel={() => setInteracting(false)}
            onBlur={() => setInteracting(false)}
            onChange={(event) =>
              onStickerTransformChange({
                ...stickerTransform,
                rotation: Number(event.target.value),
              })
            }
          />
        </label>
        <button
          className="secondary-button"
          disabled={!photo || !pickguardPhoto}
          type="button"
          onClick={() =>
            photo && onStickerTransformChange(getInitialStickerTransform(photo))
          }
        >
          <RotateCcw aria-hidden size={17} />
          Reset
        </button>
      </div>

      {photo && pickguardPhoto && stringOverlay ? (
        <div className="string-controls">
          <label className="field checkbox-field">
            <input
              checked={stringOverlay.enabled}
              type="checkbox"
              onChange={(event) =>
                onStringOverlayChange({
                  ...stringOverlay,
                  enabled: event.target.checked,
                })
              }
            />
            <span>Show virtual strings</span>
          </label>
          <label className="field">
            <span>Strings</span>
            <select
              disabled={!stringOverlay.enabled}
              value={stringOverlay.count}
              onChange={(event) =>
                onStringOverlayChange({
                  ...stringOverlay,
                  count: Number(event.target.value),
                })
              }
            >
              <option value={4}>4 strings</option>
              <option value={5}>5 strings</option>
              <option value={6}>6 strings</option>
              <option value={7}>7 strings</option>
            </select>
          </label>
          <label className="field">
            <span>String spread</span>
            <input
              disabled={!stringOverlay.enabled}
              max={photo.width * 0.42}
              min="24"
              step="1"
              type="range"
              value={stringOverlay.spread}
              onChange={(event) =>
                onStringOverlayChange({
                  ...stringOverlay,
                  spread: Number(event.target.value),
                })
              }
            />
          </label>
          <label className="field">
            <span>String opacity</span>
            <input
              disabled={!stringOverlay.enabled}
              max="1"
              min="0.2"
              step="0.01"
              type="range"
              value={stringOverlay.opacity}
              onChange={(event) =>
                onStringOverlayChange({
                  ...stringOverlay,
                  opacity: Number(event.target.value),
                })
              }
            />
          </label>
        </div>
      ) : null}
    </section>
  );
}

type StringOverlayLayerProps = {
  frame: {
    x: number;
    y: number;
    ratio: number;
  };
  overlay: StringOverlay;
  onHandlePointerDown: (
    event: ReactPointerEvent<HTMLButtonElement>,
    handle: "start" | "end",
  ) => void;
};

function StringOverlayLayer({
  frame,
  overlay,
  onHandlePointerDown,
}: StringOverlayLayerProps) {
  const lines = getStringLines(overlay);
  const ratio = frame.ratio;

  return (
    <div className="string-overlay" aria-hidden>
      <svg>
        <g opacity={overlay.opacity}>
          {lines.map((line, index) => (
            <line
              className="string-shadow"
              key={`shadow-${index}`}
              strokeWidth={(overlay.width + 1.2) * ratio}
              x1={frame.x + line.x1 * ratio}
              x2={frame.x + line.x2 * ratio}
              y1={frame.y + line.y1 * ratio}
              y2={frame.y + line.y2 * ratio}
            />
          ))}
          {lines.map((line, index) => (
            <line
              className="string-line"
              key={`line-${index}`}
              strokeWidth={overlay.width * ratio}
              x1={frame.x + line.x1 * ratio}
              x2={frame.x + line.x2 * ratio}
              y1={frame.y + line.y1 * ratio}
              y2={frame.y + line.y2 * ratio}
            />
          ))}
        </g>
      </svg>
      <button
        aria-label="Move top string guide"
        className="string-handle string-handle-start"
        style={{
          left: frame.x + overlay.start.x * ratio,
          top: frame.y + overlay.start.y * ratio,
        }}
        type="button"
        onPointerDown={(event) => onHandlePointerDown(event, "start")}
      />
      <button
        aria-label="Move bottom string guide"
        className="string-handle string-handle-end"
        style={{
          left: frame.x + overlay.end.x * ratio,
          top: frame.y + overlay.end.y * ratio,
        }}
        type="button"
        onPointerDown={(event) => onHandlePointerDown(event, "end")}
      />
    </div>
  );
}

function getStringLines(overlay: StringOverlay) {
  const dx = overlay.end.x - overlay.start.x;
  const dy = overlay.end.y - overlay.start.y;
  const length = Math.hypot(dx, dy) || 1;
  const unitX = dx / length;
  const unitY = dy / length;
  const normalX = -dy / length;
  const normalY = dx / length;
  const spacing = overlay.count > 1 ? overlay.spread / (overlay.count - 1) : 0;
  const extension = overlay.extension ?? 0;

  return Array.from({ length: overlay.count }, (_, index) => {
    const offset = (index - (overlay.count - 1) / 2) * spacing;

    return {
      x1: overlay.start.x + normalX * offset - unitX * extension,
      y1: overlay.start.y + normalY * offset - unitY * extension,
      x2: overlay.end.x + normalX * offset,
      y2: overlay.end.y + normalY * offset,
    };
  });
}

function getCssPixel(
  element: HTMLElement,
  property: "left" | "top" | "width" | "height",
) {
  const inlineValue = element.style[property];
  const computedValue = window.getComputedStyle(element)[property];
  const value = Number.parseFloat(inlineValue || computedValue);

  return Number.isFinite(value) ? value : null;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}
