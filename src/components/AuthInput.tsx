import { type InputHTMLAttributes, useState } from "react";
import TablerIcon, { type TablerIconName } from "./TablerIcon";

type AuthInputProps = InputHTMLAttributes<HTMLInputElement> & {
  compact?: boolean;
  error?: string;
  icon?: TablerIconName;
  label: string;
};

function getDefaultIcon(name?: string, type?: string): TablerIconName {
  if (type === "email" || name === "email") return "at";
  if (type === "password") return "lock";
  if (type === "tel" || name === "phone") return "phone";
  if (name === "address") return "map-pin";
  return "user";
}

function AuthInput({
  compact = false,
  error,
  icon,
  id,
  label,
  name,
  type = "text",
  ...inputProps
}: AuthInputProps) {
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const errorId = id ? `${id}-error` : undefined;
  const isPassword = type === "password";
  const resolvedType = isPassword && isPasswordVisible ? "text" : type;

  return (
    <div
      className={[
        "auth-field",
        compact ? "auth-field--compact" : "",
        error ? "has-error" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <label htmlFor={id}>{label}</label>
      <div className="auth-input-control">
        <TablerIcon
          className="auth-input-icon"
          name={icon ?? getDefaultIcon(name, type)}
          size={18}
          stroke={1.8}
        />
        <input
          id={id}
          name={name}
          type={resolvedType}
          aria-describedby={error ? errorId : undefined}
          aria-invalid={error ? "true" : "false"}
          {...inputProps}
        />
        {isPassword ? (
          <button
            type="button"
            className="auth-password-toggle"
            onClick={() => setIsPasswordVisible((current) => !current)}
            aria-label={isPasswordVisible ? "Ocultar contraseña" : "Mostrar contraseña"}
          >
            <TablerIcon name={isPasswordVisible ? "eye-off" : "eye"} size={18} />
          </button>
        ) : null}
      </div>
      {error ? (
        <p className="field-error" id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

export default AuthInput;
