import { type ReactNode, useEffect, useRef } from "react";
import TablerIcon, { type TablerIconName } from "./TablerIcon";

type ConfirmDialogTone = "danger" | "warning" | "default";

type ConfirmDialogProps = {
  cancelLabel?: string;
  busyLabel?: string;
  confirmLabel?: string;
  description: ReactNode;
  icon?: TablerIconName;
  isBusy?: boolean;
  isOpen: boolean;
  note?: ReactNode;
  onCancel: () => void;
  onConfirm?: () => void;
  title: string;
  tone?: ConfirmDialogTone;
};

export default function ConfirmDialog({
  cancelLabel = "Cancelar",
  busyLabel = "Procesando…",
  confirmLabel = "Eliminar",
  description,
  icon = "alert-triangle",
  isBusy = false,
  isOpen,
  note,
  onCancel,
  onConfirm,
  title,
  tone = "danger",
}: ConfirmDialogProps) {
  const cancelButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    cancelButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isBusy) {
        onCancel();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isBusy, isOpen, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      className="confirm-dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isBusy) {
          onCancel();
        }
      }}
      role="presentation"
    >
      <section
        aria-describedby="confirm-dialog-description"
        aria-labelledby="confirm-dialog-title"
        aria-modal="true"
        className={`confirm-dialog ${tone}`}
        role="alertdialog"
      >
        <div className="confirm-dialog-icon" aria-hidden="true">
          <TablerIcon name={icon} size={30} stroke={2} />
        </div>

        <h2 id="confirm-dialog-title">{title}</h2>
        <p id="confirm-dialog-description">{description}</p>
        {note ? <p className="confirm-dialog-note">{note}</p> : null}

        <footer className="confirm-dialog-actions">
          <button
            className="confirm-dialog-cancel"
            disabled={isBusy}
            onClick={onCancel}
            ref={cancelButtonRef}
            type="button"
          >
            {cancelLabel}
          </button>
          {onConfirm ? (
            <button
              className="confirm-dialog-confirm"
              disabled={isBusy}
              onClick={onConfirm}
              type="button"
            >
              {isBusy ? busyLabel : confirmLabel}
            </button>
          ) : null}
        </footer>
      </section>
    </div>
  );
}
