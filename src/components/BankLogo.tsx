import { type CSSProperties, useState } from "react";

type BankLogoProps = {
  color?: string;
  code: string;
  logoUrl?: string;
  name: string;
  size?: "sm" | "md";
};

export default function BankLogo({ color, code, logoUrl, name, size = "md" }: BankLogoProps) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(logoUrl) && !failed;

  return (
    <span
      className={`bank-logo bank-logo-${size}${showImage ? " has-image" : ""}`}
      style={{ "--bank-color": color || "#0f7ee8" } as CSSProperties}
      title={name}
    >
      {showImage ? (
        <img alt="" onError={() => setFailed(true)} src={logoUrl} />
      ) : (
        <span aria-hidden="true">{code.slice(0, 3).toUpperCase()}</span>
      )}
    </span>
  );
}
