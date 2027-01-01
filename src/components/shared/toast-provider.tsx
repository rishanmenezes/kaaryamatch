"use client";

import * as React from "react";
import { CheckCircle2, Info, X } from "lucide-react";

interface ToastMessage {
  id: number;
  text: string;
  tone: "default" | "accent";
}

interface ToastContextValue {
  notify: (text: string, tone?: "default" | "accent") => void;
}

const ToastContext = React.createContext<ToastContextValue>({
  notify: () => {},
});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastMessage[]>([]);
  const nextIdRef = React.useRef(1);
  const timersRef = React.useRef<Map<number, number>>(new Map());

  React.useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const id of timers.values()) {
        window.clearTimeout(id);
      }
      timers.clear();
    };
  }, []);

  const notify = React.useCallback(
    (text: string, tone: "default" | "accent" = "default") => {
      const id = nextIdRef.current++;
      setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
      const timerId = window.setTimeout(() => {
        timersRef.current.delete(id);
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 2800);
      timersRef.current.set(id, timerId);
    },
    []
  );

  const dismiss = React.useCallback((id: number) => {
    const timerId = timersRef.current.get(id);
    if (timerId !== undefined) {
      window.clearTimeout(timerId);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="no-print pointer-events-none fixed top-20 right-4 z-[70] flex max-w-[calc(100vw-2rem)] flex-col items-end gap-2 sm:right-6"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className="toast-enter pointer-events-auto flex max-w-full items-center gap-2.5 rounded-lg border border-border-strong bg-surface-elevated px-3.5 py-2.5 text-xs font-medium text-foreground shadow-lg"
          >
            {toast.tone === "accent" ? (
              <CheckCircle2
                className="h-3.5 w-3.5 shrink-0 text-accent"
                aria-hidden="true"
              />
            ) : (
              <Info
                className="h-3.5 w-3.5 shrink-0 text-foreground-subtle"
                aria-hidden="true"
              />
            )}
            <span>{toast.text}</span>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label="Dismiss notification"
              className="ml-1 rounded p-0.5 text-foreground-subtle hover:bg-muted hover:text-foreground cursor-pointer"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return React.useContext(ToastContext);
}
