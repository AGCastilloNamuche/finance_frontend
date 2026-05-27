import React, { useCallback, useState } from "react";
import { ToastContext } from "./toastContextCore";
import type { Toast, ToastOptions } from "./toastTypes";

export type {
  Toast,
  ToastAction,
  ToastOptions,
  ToastPosition,
  ToastType,
} from "./toastTypes";

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const show = useCallback((options: ToastOptions): string => {
    const id = `toast_${Math.random().toString(36).substr(2, 9)}_${Date.now()}`;
    const newToast: Toast = {
      id,
      position: "bottom-right", // Por defecto
      duration: 5000,           // Por defecto
      type: "default",          // Por defecto
      ...options,
    };

    setToasts((prev) => [...prev, newToast]);
    return id;
  }, []);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => {
      const match = prev.find((t) => t.id === id);
      if (match && match.onClose) {
        try {
          match.onClose();
        } catch (e) {
          console.error("Error in toast onClose callback:", e);
        }
      }
      return prev.filter((t) => t.id !== id);
    });
  }, []);

  const updateProgress = useCallback((id: string, progress: number) => {
    setToasts((prev) =>
      prev.map((t) => (t.id === id ? { ...t, progress: Math.min(100, Math.max(0, progress)) } : t))
    );
  }, []);

  const clearAll = useCallback(() => {
    setToasts([]);
  }, []);

  return (
    <ToastContext.Provider value={{ toasts, show, dismiss, updateProgress, clearAll }}>
      {children}
    </ToastContext.Provider>
  );
}
