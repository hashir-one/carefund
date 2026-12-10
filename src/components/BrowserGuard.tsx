"use client";

import { useEffect, useRef, useState } from "react";
import { ShieldAlert } from "lucide-react";
import { isBlockedDevToolsShortcut } from "@/lib/browserGuard";

const IS_PRODUCTION = process.env.NODE_ENV === "production";

export function BrowserGuard() {
  const [notice, setNotice] = useState("");
  const [debuggerBlocked, setDebuggerBlocked] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!IS_PRODUCTION) return;

    function triggerNotice(msg: string) {
      setNotice(msg);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => setNotice(""), 2400);
    }

    function onContextMenu(e: MouseEvent) {
      e.preventDefault();
      triggerNotice("Right-click and inspect are disabled on this portal.");
    }

    function onKeyDown(e: KeyboardEvent) {
      if (isBlockedDevToolsShortcut(e)) {
        e.preventDefault();
        e.stopPropagation();
        triggerNotice("Developer Tools shortcuts are disabled on this portal.");
      }
    }

    function onDragStart(e: DragEvent) {
      if (e.target instanceof HTMLImageElement) {
        e.preventDefault();
      }
    }

    function onSelectStart(e: Event) {
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        Boolean(target.closest("input, textarea, select, code, pre, [contenteditable='true']"))
      ) {
        return;
      }
      e.preventDefault();
    }

    // Silence client console inspection in production
    const noop = () => {};
    try {
      console.clear();
      console.log = noop;
      console.info = noop;
      console.debug = noop;
      console.warn = noop;
      console.dir = noop;
      console.table = noop;
    } catch {
      // Ignore read-only console properties
    }

    document.addEventListener("contextmenu", onContextMenu, true);
    window.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("dragstart", onDragStart, true);
    document.addEventListener("selectstart", onSelectStart, true);

    // Pause guard: triggers only when an active JS debugger pauses execution (>150ms stall)
    const probeInterval = window.setInterval(() => {
      if (navigator.webdriver) return;
      const start = performance.now();
      try {
        // eslint-disable-next-line no-new-func
        Function("debugger")();
      } catch {
        // Ignore if strict CSP blocks dynamic evaluation; listeners remain active
      }
      if (performance.now() - start > 150) {
        setDebuggerBlocked(true);
      } else {
        setDebuggerBlocked(false);
      }
    }, 2500);

    return () => {
      document.removeEventListener("contextmenu", onContextMenu, true);
      window.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("dragstart", onDragStart, true);
      document.removeEventListener("selectstart", onSelectStart, true);
      window.clearInterval(probeInterval);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  if (!IS_PRODUCTION) return null;

  return (
    <>
      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-1/2 top-20 z-[100] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/95 px-4 py-2.5 text-xs font-medium text-white shadow-xl backdrop-blur"
        >
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
          <span>{notice}</span>
        </div>
      )}

      {debuggerBlocked && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/95 p-6 text-center text-white backdrop-blur-md">
          <div className="max-w-sm space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
            <ShieldAlert className="mx-auto h-9 w-9 text-amber-400" />
            <h2 className="text-base font-bold">Developer Tools Restricted</h2>
            <p className="text-xs leading-relaxed text-slate-300">
              Browser debugging and DOM inspection are disabled to protect patient privacy and
              medical records. Close Developer Tools to continue.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-2 inline-flex min-h-[40px] items-center justify-center rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      )}
    </>
  );
}
