import { type FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AuthInput from "../components/AuthInput";
import AuthShell from "../components/AuthShell";
import { getEmailFieldError } from "../utils/formValidation";
import { useToast } from "../components/Toast/useToast";
import { getApiErrorMessage, requestPasswordReset } from "../utils/api";

function ResetPassword() {
  const navigate = useNavigate();
  const { show } = useToast();
  const [email, setEmail] = useState("");
  const [isEmailTouched, setIsEmailTouched] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const emailError = getEmailFieldError(email);
  const visibleEmailError = isEmailTouched ? emailError : "";

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsEmailTouched(true);

    if (emailError) {
      return;
    }

    setIsSubmitting(true);

    try {
      await requestPasswordReset(email);
      show({
        title: "Revisa tu correo",
        message: "Si el correo está registrado, recibirás un enlace seguro para crear una nueva contraseña.",
        type: "success",
        icon: "success",
        duration: 6000,
      });
      navigate("/login");
    } catch (error) {
      show({
        title: "No pudimos enviar el enlace",
        message: getApiErrorMessage(error, "Inténtalo nuevamente en unos minutos."),
        type: "error",
        duration: 5000,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthShell
      variant="reset"
      titleId="reset-title"
      title="Recupera el acceso a tu cuenta"
      description="Escribe el correo con el que te registraste. Te enviaremos un enlace seguro para crear una nueva contraseña."
      story="Tu información financiera sigue protegida."
      storyAuthor="Recuperación segura"
      storyRole="El enlace de recuperación es personal y temporal. Si no solicitaste el cambio, puedes ignorar el mensaje."
      footer={
        <>
          ¿Recordaste tu contraseña? <Link to="/login">Volver a iniciar sesión</Link>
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

        <button className="primary-action" type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Enviando enlace..." : "Enviar enlace de recuperación"}
        </button>
      </form>
    </AuthShell>
  );
}

export default ResetPassword;
