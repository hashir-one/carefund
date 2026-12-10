export interface KeyShortcutEventLike {
  key?: string;
  code?: string;
  keyCode?: number;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
}

const INSPECT_SHIFT_KEYS = new Set(["i", "j", "c", "k", "e"]);

/** Returns true for DevTools, view-source, and page-save browser shortcuts. */
export function isBlockedDevToolsShortcut(e: KeyShortcutEventLike): boolean {
  const key = (e.key || "").toLowerCase();
  const code = (e.code || "").toLowerCase();

  if (key === "f12" || code === "f12" || e.keyCode === 123) {
    return true;
  }

  const hasCtrlOrMeta = Boolean(e.ctrlKey || e.metaKey);

  // Ctrl+Shift+I / J / C / K / E (Windows/Linux) and Cmd+Shift+C (macOS element picker)
  if (hasCtrlOrMeta && e.shiftKey && INSPECT_SHIFT_KEYS.has(key)) {
    return true;
  }

  // Cmd+Option+I / J / C / K / U (macOS DevTools shortcuts)
  if (e.metaKey && e.altKey && (INSPECT_SHIFT_KEYS.has(key) || key === "u")) {
    return true;
  }

  // Ctrl+U / Cmd+U (View Source) and Ctrl+S / Cmd+S (Save Page)
  if (hasCtrlOrMeta && !e.shiftKey && !e.altKey && (key === "u" || key === "s")) {
    return true;
  }

  return false;
}
