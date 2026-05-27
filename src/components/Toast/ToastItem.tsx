import React, { useCallback, useEffect, useRef, useState } from "react";
import { getEffectiveThemeMode, THEME_CHANGE_EVENT } from "../../utils/theme";
import type { Toast } from "./ToastContext";
import { useToast } from "./useToast";

export default function ToastItem({ toast }: { toast: Toast }) {
  const { dismiss } = useToast();
  const {
    id,
    title,
    message,
    duration = 5000,
    icon,
    avatar,
    avatarOnline,
    badgeText,
    metaText,
    progress,
    actions,
  } = toast;

  const [isExiting, setIsExiting] = useState(false);
  const [effectiveTheme, setEffectiveTheme] = useState(getEffectiveThemeMode);
  const timerRef = useRef<number | null>(null);
  const remainingTimeRef = useRef<number>(duration || 5000);
  const startTimeRef = useRef<number>(0);

  useEffect(() => {
    const syncTheme = () => setEffectiveTheme(getEffectiveThemeMode());

    window.addEventListener(THEME_CHANGE_EVENT, syncTheme);
    return () => window.removeEventListener(THEME_CHANGE_EVENT, syncTheme);
  }, []);

  const handleClose = useCallback(() => {
    setIsExiting(true);
    setTimeout(() => {
      dismiss(id);
    }, 300); // Duración de la animación de salida
  }, [dismiss, id]);

  // Temporizador para autocerrado (pausable con hover)
  useEffect(() => {
    if (duration === null || duration <= 0) return;

    const startTimer = () => {
      startTimeRef.current = Date.now();
      timerRef.current = window.setTimeout(() => {
        handleClose();
      }, remainingTimeRef.current);
    };

    startTimer();

    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, [duration, handleClose]);

  const handleMouseEnter = () => {
    if (duration === null || duration <= 0 || !timerRef.current) return;
    window.clearTimeout(timerRef.current);
    const elapsed = Date.now() - startTimeRef.current;
    remainingTimeRef.current = Math.max(0, remainingTimeRef.current - elapsed);
  };

  const handleMouseLeave = () => {
    if (duration === null || duration <= 0) return;
    startTimeRef.current = Date.now();
    timerRef.current = window.setTimeout(() => {
      handleClose();
    }, remainingTimeRef.current);
  };

  // Renderizar icono predefinido o personalizado
  const renderIcon = () => {
    if (!icon || icon === "none") return null;

    if (React.isValidElement(icon)) {
      return <div className="toast-icon-wrapper">{icon}</div>;
    }

    if (icon === "success") {
      return (
        <div className="toast-icon-wrapper success">
          <div className="icon-success-circle">
            <div className="icon-success-glow"></div>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12"></polyline>
            </svg>
          </div>
        </div>
      );
    }

    if (icon === "upload") {
      return (
        <div className="toast-icon-wrapper upload">
          <div className="icon-upload-box">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242" />
              <path d="M12 12v9" />
              <path d="m8 16 4-4 4 4" />
            </svg>
          </div>
        </div>
      );
    }

    if (icon === "update") {
      return (
        <div className="toast-icon-wrapper update">
          <div className="icon-update-box">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m21 16-9 .5-9-.5V8l9-4.5L21 8v8Z" />
              <path d="M12 22v-5.5" />
              <path d="m12 16.5-9-5.5" />
              <path d="m12 16.5 9-5.5" />
              <path d="m3 8 9 5.5L21 8" />
              <path d="M12 3v5.5" />
            </svg>
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <div
      className={`toast-item-card ${effectiveTheme} ${isExiting ? "exiting" : "entering"}`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      role="alert"
    >
      <div className="toast-main-layout">
        {/* Renderizar Avatar si existe, si no, el Icono */}
        {avatar ? (
          <div className="toast-avatar-wrapper">
            <img src={avatar} alt="User avatar" className="toast-avatar-img" />
            {avatarOnline && <span className="toast-avatar-status-badge"></span>}
          </div>
        ) : (
          renderIcon()
        )}

        <div className="toast-content-wrapper">
          {/* Fila del Título y Meta/Badge con separador visual pipe */}
          {(title || metaText || badgeText) && (
            <div className="toast-header-row">
              <div className="toast-title-container">
                {title && <span className="toast-title-text">{title}</span>}
                {badgeText && (
                  <>
                    <span className="toast-header-separator">|</span>
                    <span className="toast-title-badge">{badgeText}</span>
                  </>
                )}
                {metaText && (
                  <>
                    <span className="toast-header-separator">|</span>
                    <span className="toast-meta-text">{metaText}</span>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Mensaje */}
          {message && <div className="toast-message-text">{message}</div>}

          {/* Barra de Progreso (si aplica) */}
          {progress !== undefined && (
            <div className="toast-progress-container">
              <div className="toast-progress-track">
                <div
                  className="toast-progress-bar"
                  style={{ width: `${progress}%` }}
                ></div>
              </div>
              <span className="toast-progress-percentage">{progress}%</span>
            </div>
          )}

          {/* Acciones */}
          {actions && actions.length > 0 && (
            <div className="toast-actions-container">
              {actions.map((act, index) => (
                <button
                  key={`${act.label}_${index}`}
                  type="button"
                  className={`toast-action-btn ${act.variant || "link"}`}
                  onClick={(e) => {
                    if (act.onClick) {
                      act.onClick(id, e);
                    } else {
                      handleClose();
                    }
                  }}
                >
                  {act.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Botón de Cerrar */}
        <button
          type="button"
          className="toast-close-btn"
          onClick={handleClose}
          aria-label="Cerrar notificación"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>
    </div>
  );
}
