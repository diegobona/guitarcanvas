"use client";

import { RotateCcw, ZoomIn } from "lucide-react";
import {
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { getArtworkRenderPlan, loadArtworkImage } from "@/lib/ai/artwork";
import type { ArtworkPlacement } from "@/lib/ai/contracts";
import type { SampleGuitar } from "@/lib/ai/sampleGuitars";
import { getContainedPhotoFrame, type Point } from "@/lib/pickguard/geometry";
import styles from "./sample-guitar-stage.module.css";

type SampleGuitarStageProps = {
  guitar: SampleGuitar;
  artworkUrl: string | null;
  placement: ArtworkPlacement;
  onPlacementChange: (next: ArtworkPlacement) => void;
  onReset: () => void;
  localLanguage?: boolean;
};

type DragMode =
  | {
      kind: "artwork";
      pointerId: number;
      startClientX: number;
      startClientY: number;
      startX: number;
      startY: number;
    }
  | {
      kind: "pan";
      pointerId: number;
      startClientX: number;
      startClientY: number;
      startPan: Point;
    };

const sampleMaskCache = new Map<string, Promise<HTMLImageElement>>();

function loadSampleAsset(url: string): Promise<HTMLImageElement> {
  const cached = sampleMaskCache.get(url);
  if (cached) return cached;
  const pending = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => {
      sampleMaskCache.delete(url);
      reject(new Error("Could not load sample guitar mask."));
    };
    img.src = url;
  });
  sampleMaskCache.set(url, pending);
  return pending;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function toSignedDegrees(rotation: number) {
  const wrapped = ((rotation % 360) + 360) % 360;
  return wrapped > 180 ? wrapped - 360 : wrapped;
}

export function SampleGuitarStage({
  guitar,
  artworkUrl,
  placement,
  onPlacementChange,
  onReset,
  localLanguage = false,
}: SampleGuitarStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<DragMode | null>(null);
  const [stageSize, setStageSize] = useState({ width: 800, height: 600 });
  const [dragging, setDragging] = useState(false);
  const [zoomState, setZoomState] = useState<{
    guitarId: string;
    zoom: number;
    pan: Point;
  }>({
    guitarId: guitar.id,
    zoom: 1,
    pan: { x: 0, y: 0 },
  });
  const [loadedPair, setLoadedPair] = useState<{
    key: string;
    art: HTMLImageElement;
    mask: HTMLImageElement;
  } | null>(null);

  const viewZoom = zoomState.guitarId === guitar.id ? zoomState.zoom : 1;
  const viewPan =
    zoomState.guitarId === guitar.id ? zoomState.pan : { x: 0, y: 0 };

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    if (rect.width && rect.height) {
      setStageSize({ width: rect.width, height: rect.height });
    }
    const observer = new ResizeObserver((entries) => {
      const next = entries[0]?.contentRect;
      if (next?.width && next.height) {
        setStageSize({ width: next.width, height: next.height });
      }
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  const assetKey = artworkUrl ? `${guitar.maskUrl}::${artworkUrl}` : "";

  useEffect(() => {
    if (!artworkUrl) return;
    let active = true;
    Promise.all([loadArtworkImage(artworkUrl), loadSampleAsset(guitar.maskUrl)])
      .then(([art, mask]) => {
        if (active) setLoadedPair({ key: `${guitar.maskUrl}::${artworkUrl}`, art, mask });
      })
      .catch(() => {
        /* Handled by parent preview error banner if artwork fails to decode. */
      });
    return () => {
      active = false;
    };
  }, [artworkUrl, guitar.maskUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = guitar.photo.width;
    const h = guitar.photo.height;
    ctx.clearRect(0, 0, w, h);

    if (!loadedPair || loadedPair.key !== assetKey) return;
    const { art, mask } = loadedPair;
    const mb = guitar.maskBounds;
    const plan = getArtworkRenderPlan(
      { width: mb.width, height: mb.height },
      { width: art.naturalWidth, height: art.naturalHeight },
      placement,
    );

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.save();
    ctx.translate(mb.x + plan.centerX, mb.y + plan.centerY);
    ctx.rotate((plan.rotation * Math.PI) / 180);
    ctx.drawImage(art, -plan.width / 2, -plan.height / 2, plan.width, plan.height);
    ctx.restore();

    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(mask, 0, 0, w, h);
    ctx.globalCompositeOperation = "source-over";
  }, [assetKey, guitar.maskBounds, guitar.photo.height, guitar.photo.width, loadedPair, placement]);

  const photoFrame = useMemo(
    () => getContainedPhotoFrame(stageSize, guitar.photo),
    [guitar.photo, stageSize],
  );

  function clampViewPan(pan: Point, zoom: number): Point {
    if (zoom <= 1) return { x: 0, y: 0 };
    const maxPanX = Math.max(
      0,
      (photoFrame.width * zoom - stageSize.width) / 2 + stageSize.width * 0.22,
    );
    const maxPanY = Math.max(
      0,
      (photoFrame.height * zoom - stageSize.height) / 2 + stageSize.height * 0.22,
    );
    return {
      x: clamp(pan.x, -maxPanX, maxPanX),
      y: clamp(pan.y, -maxPanY, maxPanY),
    };
  }

  function updateZoom(nextZoom: number) {
    const clamped = clamp(Number(nextZoom.toFixed(2)), 1, 3);
    setZoomState((prev) => {
      const basePan = prev.guitarId === guitar.id ? prev.pan : { x: 0, y: 0 };
      return {
        guitarId: guitar.id,
        zoom: clamped,
        pan: clamped <= 1 ? { x: 0, y: 0 } : clampViewPan(basePan, clamped),
      };
    });
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!artworkUrl || event.button !== 0) return;
    const stage = stageRef.current;
    if (!stage) return;
    event.preventDefault();

    const rect = stage.getBoundingClientRect();
    const stageCenterX = rect.width / 2;
    const stageCenterY = rect.height / 2;
    const localStageX =
      (event.clientX - rect.left - stageCenterX - viewPan.x) / viewZoom +
      stageCenterX;
    const localStageY =
      (event.clientY - rect.top - stageCenterY - viewPan.y) / viewZoom +
      stageCenterY;
    const photoX = (localStageX - photoFrame.x) / photoFrame.ratio;
    const photoY = (localStageY - photoFrame.y) / photoFrame.ratio;

    const mb = guitar.maskBounds;
    const insideGuard =
      photoX >= mb.x - 24 &&
      photoX <= mb.x + mb.width + 24 &&
      photoY >= mb.y - 24 &&
      photoY <= mb.y + mb.height + 24;

    if (viewZoom > 1 && !insideGuard) {
      dragRef.current = {
        kind: "pan",
        pointerId: event.pointerId,
        startClientX: event.clientX,
        startClientY: event.clientY,
        startPan: viewPan,
      };
    } else {
      let effectiveStartX = clamp(placement.x, -0.5, 0.5);
      let effectiveStartY = clamp(placement.y, -0.5, 0.5);
      if (loadedPair && loadedPair.key === assetKey) {
        const plan = getArtworkRenderPlan(
          { width: mb.width, height: mb.height },
          {
            width: loadedPair.art.naturalWidth,
            height: loadedPair.art.naturalHeight,
          },
          placement,
        );
        effectiveStartX = clamp((plan.centerX - mb.width / 2) / mb.width, -0.5, 0.5);
        effectiveStartY = clamp((plan.centerY - mb.height / 2) / mb.height, -0.5, 0.5);
      }
      dragRef.current = {
        kind: "artwork",
        pointerId: event.pointerId,
        startClientX: event.clientX,
        startClientY: event.clientY,
        startX: effectiveStartX,
        startY: effectiveStartY,
      };
    }

    setDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const dxScreen = event.clientX - drag.startClientX;
    const dyScreen = event.clientY - drag.startClientY;

    if (drag.kind === "pan") {
      const nextPan = clampViewPan(
        { x: drag.startPan.x + dxScreen, y: drag.startPan.y + dyScreen },
        viewZoom,
      );
      setZoomState({ guitarId: guitar.id, zoom: viewZoom, pan: nextPan });
      return;
    }

    const scalePx = photoFrame.ratio * viewZoom;
    if (scalePx <= 0) return;
    const dxPhoto = dxScreen / scalePx;
    const dyPhoto = dyScreen / scalePx;
    const mb = guitar.maskBounds;

    onPlacementChange({
      ...placement,
      x: clamp(drag.startX + dxPhoto / mb.width, -0.5, 0.5),
      y: clamp(drag.startY + dyPhoto / mb.height, -0.5, 0.5),
    });
  }

  function finishPointer(event: ReactPointerEvent<HTMLDivElement>) {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  const signedRotation = toSignedDegrees(placement.rotation);

  return (
    <section className="editor-panel">
      <div className="stage-wrap">
        <div className="editor-stage" ref={stageRef}>
          <div
            className={`${styles.viewport} ${dragging ? styles.dragging : styles.draggable}`}
            style={{
              transform: `translate(${viewPan.x}px, ${viewPan.y}px) scale(${viewZoom})`,
              transformOrigin: "center center",
            }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishPointer}
            onPointerCancel={finishPointer}
          >
            <img
              alt={guitar.label}
              className={styles.basePhoto}
              draggable={false}
              src={guitar.photo.dataUrl}
              style={{
                left: photoFrame.x,
                top: photoFrame.y,
                width: photoFrame.width,
                height: photoFrame.height,
              }}
            />
            <canvas
              aria-label={`${guitar.label} pickguard artwork preview`}
              className={styles.artworkCanvas}
              height={guitar.photo.height}
              ref={canvasRef}
              style={{
                left: photoFrame.x,
                top: photoFrame.y,
                width: photoFrame.width,
                height: photoFrame.height,
              }}
              width={guitar.photo.width}
            />
            <img
              alt=""
              aria-hidden="true"
              className={styles.foregroundLayer}
              draggable={false}
              src={guitar.foregroundUrl}
              style={{
                left: photoFrame.x,
                top: photoFrame.y,
                width: photoFrame.width,
                height: photoFrame.height,
              }}
            />
          </div>

          <div className="zoom-hud" role="group" aria-label="Zoom guitar photo">
            <ZoomIn aria-hidden className="zoom-icon" size={14} />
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
            <button
              aria-label="Reset zoom"
              className="zoom-level"
              title="Reset zoom"
              type="button"
              onClick={() => updateZoom(1)}
            >
              {Math.round(viewZoom * 100)}%
            </button>
          </div>
        </div>
      </div>

      <div className="editor-controls">
        <label className="field">
          <span>{localLanguage ? "图案缩放" : "Scale artwork"}</span>
          <input
            aria-label={localLanguage ? "图案缩放" : "Scale artwork"}
            disabled={!artworkUrl}
            max="3"
            min="1"
            step="0.01"
            type="range"
            value={clamp(placement.scale, 1, 3)}
            onChange={(event) =>
              onPlacementChange({
                ...placement,
                scale: Number(event.target.value),
              })
            }
          />
        </label>
        <label className="field">
          <span>{localLanguage ? "图案角度" : "Rotate artwork"}</span>
          <input
            aria-label={localLanguage ? "图案角度" : "Rotate artwork"}
            disabled={!artworkUrl}
            max="180"
            min="-180"
            step="1"
            type="range"
            value={signedRotation}
            onChange={(event) =>
              onPlacementChange({
                ...placement,
                rotation: Number(event.target.value),
              })
            }
          />
        </label>
        <button
          className="secondary-button"
          disabled={!artworkUrl}
          type="button"
          onClick={() => {
            updateZoom(1);
            onReset();
          }}
        >
          <RotateCcw aria-hidden size={17} />
          {localLanguage ? "重置" : "Reset"}
        </button>
      </div>
    </section>
  );
}
