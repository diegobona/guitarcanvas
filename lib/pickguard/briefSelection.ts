const selectionKey = "guitarcanvas:brief-selection";

export function rememberBriefSelection(query: string) {
  try {
    window.sessionStorage.setItem(selectionKey, query);
  } catch {
    // The preview's direct link still carries the selection if storage is disabled.
  }
}

export function readBriefSelection(search: string) {
  const explicit = new URLSearchParams(search);
  if (explicit.has("model") || explicit.has("finish")) return explicit;
  try {
    return new URLSearchParams(window.sessionStorage.getItem(selectionKey) ?? "");
  } catch {
    return explicit;
  }
}
