import type React from "react";

export type ToastType = "success" | "info" | "warning" | "error" | "default";
export type ToastPosition =
  | "top-right"
  | "top-left"
  | "bottom-right"
  | "bottom-left"
  | "top-center"
  | "bottom-center";

export interface ToastAction {
  label: string;
  onClick?: (toastId: string, event: React.MouseEvent<HTMLButtonElement>) => void;
  variant?: "primary" | "secondary" | "link" | "danger" | "primary-dark" | "secondary-dark";
}

export interface ToastOptions {
  title?: string | React.ReactNode;
  message?: string | React.ReactNode;
  type?: ToastType;
  position?: ToastPosition;
  duration?: number | null;
  icon?: React.ReactNode | "success" | "upload" | "update" | "none";
  avatar?: string;
  avatarOnline?: boolean;
  badgeText?: string;
  metaText?: string;
  progress?: number;
  actions?: ToastAction[];
  onClose?: () => void;
}

export interface Toast extends ToastOptions {
  id: string;
}

export interface ToastContextType {
  toasts: Toast[];
  show: (options: ToastOptions) => string;
  dismiss: (id: string) => void;
  updateProgress: (id: string, progress: number) => void;
  clearAll: () => void;
}
