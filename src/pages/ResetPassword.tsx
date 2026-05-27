import { type FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AuthInput from "../components/AuthInput";
import AuthShell from "../components/AuthShell";
import { getEmailFieldError } from "../utils/formValidation";
import { useToast } from "../components/Toast/useToast";

function ResetPassword() {
  const navigate = useNavigate();
  const { show } = useToast();
  const [email, setEmail] = useState("");
  const [isEmailTouched, setIsEmailTouched] = useState(false);
  const emailError = getEmailFieldError(email);
  const visibleEmailError = isEmailTouched ? emailError : "";

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsEmailTouched(true);

    if (emailError) {
      return;
    }

    show({
      title: "Correo de recuperación",
      message: "Se han enviado las instrucciones de recuperación a tu dirección de correo.",
      type: "success",
      icon: "success",
      duration: 5000,
    });

    navigate("/login");
  };

  return (
    <AuthShell
      titleId="reset-title"
      title="Restablecer contraseña"
      description="Recupera el acceso para seguir cuidando tu presupuesto, tus pagos y tus metas de ahorro."
      story="Tus finanzas necesitan continuidad. Restablece tu acceso y vuelve a ver que hace la app por ti: ordenar, alertar y simplificar tu dinero."
      storyAuthor="Acceso protegido"
      storyRole="Cuidado de tus datos financieros"
      footer={
        <>
          ¿Recordaste tu contraseña? <Link to="/login">Volver al login</Link>
        </>
      }
    >
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <AuthInput
          id="reset-email"
          name="email"
          label="Correo electrónico"
          type="email"
          autoComplete="email"
          placeholder="hola@correo.com"
          value={email}
          error={visibleEmailError}
          onBlur={() => setIsEmailTouched(true)}
          onFocus={() => setIsEmailTouched(true)}
          onChange={(event) => setEmail(event.target.value)}
        />

        <button className="primary-action" type="submit">
          Enviar instrucciones
        </button>
      </form>
    </AuthShell>
  );
}

export default ResetPassword;
