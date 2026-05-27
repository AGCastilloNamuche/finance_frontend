export type ThemeMode = "light" | "dark" | "system";
export type EffectiveThemeMode = "light" | "dark";

const THEME_KEY = "redito_theme_mode";
export const THEME_CHANGE_EVENT = "redito:theme-change";

export const getThemeMode = (): ThemeMode => {
  if (typeof window === "undefined") return "system";
  const stored = localStorage.getItem(THEME_KEY);
  if (stored === "light" || stored === "dark" || stored === "system") {
    return stored;
  }
  return "system";
};

export const applyTheme = (): void => {
  if (typeof window === "undefined") return;

  const mode = getThemeMode();
  const html = document.documentElement;
  let effectiveMode: EffectiveThemeMode;

  // Limpiar clases previas de tema
  html.classList.remove("dark", "light");

  if (mode === "dark") {
    html.classList.add("dark");
    effectiveMode = "dark";
  } else if (mode === "light") {
    html.classList.add("light");
    effectiveMode = "light";
  } else {
    // Sincronizar con la preferencia del sistema
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    if (prefersDark) {
      html.classList.add("dark");
      effectiveMode = "dark";
    } else {
      html.classList.add("light");
      effectiveMode = "light";
    }
  }

  window.dispatchEvent(
    new CustomEvent(THEME_CHANGE_EVENT, {
      detail: { mode: effectiveMode },
    }),
  );
};

export const setThemeMode = (mode: ThemeMode): void => {
  if (typeof window === "undefined") return;
  localStorage.setItem(THEME_KEY, mode);
  applyTheme();
};

export const getEffectiveThemeMode = (): EffectiveThemeMode => {
  if (typeof window === "undefined") return "light";

  const html = document.documentElement;
  if (html.classList.contains("dark")) return "dark";
  if (html.classList.contains("light")) return "light";

  const mode = getThemeMode();
  if (mode === "dark" || mode === "light") return mode;

  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
};

// Escuchar cambios de preferencia del sistema si está en modo "system"
if (typeof window !== "undefined") {
  const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
  const handler = () => {
    if (getThemeMode() === "system") {
      applyTheme();
    }
  };

  if (mediaQuery.addEventListener) {
    mediaQuery.addEventListener("change", handler);
  } else {
    mediaQuery.addListener(handler);
  }
}
