"use client";

import { LoaderCircle, Sparkles } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { DesignStyle } from "@/lib/ai/contracts";
import styles from "./ai-studio.module.css";

type Props = {
  prompt: string;
  style: DesignStyle;
  referenceDataUrl?: string;
  disabled: boolean;
  onGenerated: (image: Blob, filename: string) => void;
  onGeneratingChange: (isGenerating: boolean) => void;
};

const imageExtensions: Record<string, string | undefined> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

async function verifyArtwork(file: File) {
  if (file.size > 20 * 1024 * 1024) throw new Error("请选择 20 MB 以内的图片。");
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const header = String.fromCharCode(...bytes);
  const supported = (file.type === "image/png" && header.startsWith("\x89PNG\r\n\x1a\n"))
    || (file.type === "image/jpeg" && header.startsWith("\xff\xd8\xff"))
    || (file.type === "image/webp" && header.startsWith("RIFF") && header.slice(8) === "WEBP");
  if (!supported) throw new Error("请选择 PNG、JPEG 或 WebP 原图。");
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error("这张图片无法读取，请重新选择原图。"); });
  bitmap.close();
}

const ownerHint = "请用当前浏览器打开你电脑上的专用入口（%USERPROFILE%\\.guitarcanvas\\local-ai\\open.html），再回到这里点击生成。";
const serviceHint = "无法连接本地 AI 测试服务。请确认 npm run dev:ai 正在运行，然后再点击生成。";

async function pairBrowser() {
  if (location.origin !== "http://127.0.0.1:4317") throw new Error(ownerHint);
  const response = await fetch("/api/local-ai/pair", {
    method: "POST", credentials: "same-origin", cache: "no-store", redirect: "error",
    headers: { "Content-Type": "application/json" }, body: "{}", signal: AbortSignal.timeout(15_000),
  }).catch(() => { throw new Error(serviceHint); });
  if (response.status === 403) throw new Error(ownerHint);
  if (!response.ok) throw new Error(serviceHint);
  const status = await response.json().catch(() => null);
  if (!status || typeof status !== "object" || !("enabled" in status) || status.enabled !== true) {
    throw new Error(serviceHint);
  }
}

export function LocalGenerationButton({ prompt, style, referenceDataUrl, disabled, onGenerated, onGeneratingChange }: Props) {
  const [operation, setOperation] = useState<"generate" | "open" | null>(null);
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  const pendingPair = useRef<Promise<void> | null>(null);
  const authorize = useCallback(() => {
    pendingPair.current ??= pairBrowser().finally(() => { pendingPair.current = null; });
    return pendingPair.current;
  }, []);

  useEffect(() => {
    let active = true;
    void authorize().catch(failure => {
      if (active) setError(failure instanceof Error ? failure.message : serviceHint);
    });
    return () => {
      active = false;
      request.current?.abort();
    };
  }, [authorize]);

  async function generate() {
    if (disabled || request.current) return;
    const brief = prompt.trim();
    if (brief.length < 10) {
      setError("请至少输入 10 个字符，描述想要的图案或配色。");
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    controller.signal.addEventListener("abort", () => onGeneratingChange(false), { once: true });
    setOperation("generate");
    setError("");
    try {
      onGeneratingChange(true);
      await authorize();
      if (controller.signal.aborted) return;
      const response = await fetch("/api/local-ai/generate", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: brief, style, referenceDataUrl }),
        signal: controller.signal,
      });
      if (!response.ok) {
        if (response.status === 403) throw new Error(ownerHint);
        const failure = await response.json().catch(() => null);
        const message = failure && typeof failure === "object" && "message" in failure ? failure.message : null;
        throw new Error(typeof message === "string" ? message : "本地生成失败，请稍后再试。");
      }
      const image = await response.blob();
      const extension = imageExtensions[image.type];
      if (!extension || !image.size) throw new Error("生图服务没有返回可查看的图片。");
      if (controller.signal.aborted) return;
      onGenerated(image, `guitarcanvas-local-${Date.now()}.${extension}`);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "本地生成失败，请再试一次。");
    } finally {
      request.current = null;
      if (!controller.signal.aborted) {
        setOperation(null);
        onGeneratingChange(false);
      }
    }
  }

  async function openArtwork(file: File | undefined) {
    if (!file || disabled || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setOperation("open");
    setError("");
    try {
      await verifyArtwork(file);
      if (!controller.signal.aborted) onGenerated(file, file.name);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "无法打开原图。");
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setOperation(null);
    }
  }

  return (
    <>
      <button type="button" className={styles.primary} disabled={disabled || operation !== null} onClick={() => void generate()}>
        {operation === "generate" ? <LoaderCircle size={17} className={styles.spin} aria-hidden /> : <Sparkles size={17} aria-hidden />}
        {operation === "generate" ? "正在生成…" : "本地免费生成"}
      </button>
      <p className={styles.privacy}>本机测试，每次生成一张，使用你的生图 API 额度。</p>
      <input ref={fileInput} type="file" className={styles.fileInput} tabIndex={-1} aria-label="选择已有原图" accept="image/png,image/jpeg,image/webp"
        disabled={disabled || operation !== null} onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          void openArtwork(file);
        }} />
      <button type="button" className={styles.textButton} disabled={disabled || operation !== null} onClick={() => fileInput.current?.click()}>
        {operation === "open" ? "正在打开原图…" : "打开已有原图"}
      </button>
      {error && <p className={styles.error} role="alert">{error}</p>}
    </>
  );
}
