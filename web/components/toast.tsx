"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

type Toast = { id: number; text: string; action?: { label: string; run: () => void } };
type Show = (text: string, action?: Toast["action"]) => void;

const ToastContext = createContext<Show>(() => undefined);

export const useToast = () => useContext(ToastContext);

// A message that must survive a full page load (for example after "Reset demo").
export function queueToast(text: string) {
  sessionStorage.setItem("bd_toast", text);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback<Show>((text, action) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ id: Date.now(), text, action });
    timer.current = setTimeout(() => setToast(null), action ? 8000 : 5000);
  }, []);

  useEffect(() => {
    const queued = sessionStorage.getItem("bd_toast");
    if (queued) {
      sessionStorage.removeItem("bd_toast");
      show(queued);
    }
  }, [show]);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
        {toast && (
          <div
            key={toast.id}
            className="bd-in pointer-events-auto flex max-w-md items-center gap-4 rounded-md bg-text px-4 py-3 text-sm text-surface shadow-pop"
          >
            <span>{toast.text}</span>
            {toast.action && (
              <button
                type="button"
                onClick={() => {
                  toast.action?.run();
                  setToast(null);
                }}
                className="min-h-8 shrink-0 rounded-sm px-2 font-semibold underline underline-offset-2"
              >
                {toast.action.label}
              </button>
            )}
            <button
              type="button"
              aria-label="Dismiss message"
              onClick={() => setToast(null)}
              className="grid size-8 shrink-0 place-items-center rounded-sm opacity-80 hover:opacity-100"
            >
              <svg aria-hidden viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M5 5l10 10M15 5L5 15" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}
