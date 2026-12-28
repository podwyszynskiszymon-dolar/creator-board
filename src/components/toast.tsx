"use client";

import { X } from "lucide-react";

import { useI18n } from "@/i18n/client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";

import { undoAction } from "@/app/(app)/actions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Small pop-up messages ("toasts"), e.g. "Board moved · Undo".
 *
 * Built in-house instead of a library: it only uses classes from our own CSS,
 * so it works with the strict Content-Security-Policy (no injected <style>).
 * Screen readers announce messages through the live regions below.
 */

type Toast = {
  id: number;
  message: string;
  tone: "default" | "error";
  /** Activity-log change to reverse when "Undo" is pressed. */
  undoTx?: string | null | undefined;
};

type ShowToast = (toast: Omit<Toast, "id">) => void;

const ToastContext = createContext<ShowToast | null>(null);

const VISIBLE_MS = { default: 6000, error: 8000 } as const;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setToasts((all) => all.filter((t) => t.id !== id)), []);

  const show = useCallback<ShowToast>((toast) => {
    const id = nextId.current++;
    // Keep at most 3 on screen; the newest goes at the bottom.
    setToasts((all) => [...all.slice(-2), { ...toast, id }]);
  }, []);

  const value = useMemo(() => show, [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {/* Above dialogs (z-50) and the photo viewer (z-60), so their messages can be read. */}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[70] flex flex-col items-center gap-2 p-4 max-md:pb-[calc(6rem+env(safe-area-inset-bottom))] sm:items-end"
        aria-live="polite"
        role="status"
      >
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onDismiss={dismiss} onShow={show} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastItem({ toast, onDismiss, onShow }: { toast: Toast; onDismiss: (id: number) => void; onShow: ShowToast }) {
  const { t, msg } = useI18n();
  const [undoing, startUndo] = useTransition();
  const [paused, setPaused] = useState(false);

  // Auto-close, but not while the pointer or keyboard focus is on the toast.
  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(() => onDismiss(toast.id), VISIBLE_MS[toast.tone]);
    return () => window.clearTimeout(timer);
  }, [paused, toast.id, toast.tone, onDismiss]);

  function undo() {
    if (!toast.undoTx) return;
    const txId = toast.undoTx;
    startUndo(async () => {
      const result = await undoAction(txId);
      onDismiss(toast.id);
      onShow(result.error ? { message: result.error, tone: "error" } : { message: t.common.undone, tone: "default" });
    });
  }

  return (
    <div
      role={toast.tone === "error" ? "alert" : undefined}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={cn(
        // Dark (ink) toasts, like the hero card: they stand out from the light page without a border.
        "pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-2xl bg-ink py-2.5 pr-2.5 pl-4 text-sm text-ink-foreground shadow-lift",
        "animate-in fade-in slide-in-from-bottom-4 zoom-in-95 duration-(--duration-slow) ease-(--ease-spring) motion-reduce:animate-none",
        toast.tone === "error" && "bg-destructive text-white",
      )}
    >
      {/* Messages from the server arrive in English; msg() shows them in the app's language. */}
      <span className="flex-1">{msg(toast.message)}</span>
      {toast.undoTx && (
        <Button size="sm" disabled={undoing} onClick={undo} className="bg-caramel text-[#161616] shadow-none hover:bg-caramel/90">
          {undoing ? t.common.undoing : t.common.undo}
        </Button>
      )}
      <button
        type="button"
        aria-label={t.common.closeMessage}
        onClick={() => onDismiss(toast.id)}
        className="flex size-8 items-center justify-center rounded-full text-current/70 transition-colors hover:bg-current/10 hover:text-current"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}

/** Show a toast from any client component inside the app layout. */
export function useToast(): ShowToast {
  const show = useContext(ToastContext);
  if (!show) throw new Error("useToast must be used inside <ToastProvider>.");
  return show;
}
