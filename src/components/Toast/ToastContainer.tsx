import { createPortal } from "react-dom";
import type { ToastPosition } from "./ToastContext";
import { useToast } from "./useToast";
import ToastItem from "./ToastItem";

export default function ToastContainer() {
  const { toasts } = useToast();

  if (toasts.length === 0) return null;

  // Agrupar toasts por su posición
  const groupedToasts: Record<ToastPosition, typeof toasts> = {
    "top-right": [],
    "top-left": [],
    "bottom-right": [],
    "bottom-left": [],
    "top-center": [],
    "bottom-center": [],
  };

  toasts.forEach((toast) => {
    const pos = toast.position || "bottom-right";
    groupedToasts[pos].push(toast);
  });

  const positions = Object.keys(groupedToasts) as ToastPosition[];

  const portalContent = (
    <>
      {positions.map((pos) => {
        const list = groupedToasts[pos];
        if (list.length === 0) return null;

        return (
          <div key={pos} className={`toast-position-container ${pos}`}>
            {list.map((toast) => (
              <ToastItem key={toast.id} toast={toast} />
            ))}
          </div>
        );
      })}
    </>
  );

  // Renderizar en un portal al final del body para evitar problemas de posicionamiento y z-index
  return createPortal(portalContent, document.body);
}
