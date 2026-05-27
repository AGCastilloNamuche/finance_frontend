import { useEffect, useState } from "react";
import { getThemeMode, setThemeMode, type ThemeMode } from "../utils/theme";

export default function ThemeToggle() {
  const [mode, setMode] = useState<ThemeMode>(() => getThemeMode());
  const [open, setOpen] = useState(false);

  const handleSelect = (selected: ThemeMode) => {
    setMode(selected);
    setThemeMode(selected);
    setOpen(false);
  };

  const getLabel = () => {
    switch (mode) {
      case "light":
        return "☀️ Claro";
      case "dark":
        return "🌙 Oscuro";
      default:
        return "💻 Sistema";
    }
  };

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = () => {
      setOpen(false);
    };
    document.addEventListener("click", handleOutsideClick);
    return () => {
      document.removeEventListener("click", handleOutsideClick);
    };
  }, [open]);

  return (
    <div
      className="theme-toggle-container"
      style={{ position: "relative" }}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        onClick={() => setOpen(!open)}
        className="theme-toggle-btn"
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span>{getLabel()}</span>
        <svg
          width="10"
          height="6"
          viewBox="0 0 10 6"
          fill="none"
          style={{
            transform: open ? "rotate(180deg)" : "rotate(0deg)",
            transition: "transform 0.2s ease",
          }}
        >
          <path
            d="M1 1L5 5L9 1"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {open && (
        <ul className="theme-toggle-menu" role="listbox">
          <li
            onClick={() => handleSelect("light")}
            className={mode === "light" ? "active" : ""}
            role="option"
            aria-selected={mode === "light"}
          >
            ☀️ Modo Claro
          </li>
          <li
            onClick={() => handleSelect("dark")}
            className={mode === "dark" ? "active" : ""}
            role="option"
            aria-selected={mode === "dark"}
          >
            🌙 Modo Oscuro
          </li>
          <li
            onClick={() => handleSelect("system")}
            className={mode === "system" ? "active" : ""}
            role="option"
            aria-selected={mode === "system"}
          >
            💻 Del Sistema
          </li>
        </ul>
      )}
    </div>
  );
}
