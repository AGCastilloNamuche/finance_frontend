import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import logo from "../assets/logo.svg";
import logoWrite from "../assets/logo-write.svg";
import {
  getEffectiveThemeMode,
  THEME_CHANGE_EVENT,
  type EffectiveThemeMode,
} from "../utils/theme";

type BrandLogoProps = {
  alt?: string;
  className?: string;
  style?: CSSProperties;
};

function useEffectiveTheme() {
  const [theme, setTheme] = useState<EffectiveThemeMode>(() => getEffectiveThemeMode());

  useEffect(() => {
    const syncTheme = () => {
      setTheme(getEffectiveThemeMode());
    };

    window.addEventListener(THEME_CHANGE_EVENT, syncTheme);
    syncTheme();

    return () => {
      window.removeEventListener(THEME_CHANGE_EVENT, syncTheme);
    };
  }, []);

  return theme;
}

export default function BrandLogo({
  alt = "Rédito",
  className,
  style,
}: BrandLogoProps) {
  const theme = useEffectiveTheme();
  const logoSrc = theme === "light" ? logo : logoWrite;

  return <img src={logoSrc} alt={alt} className={className} style={style} />;
}
