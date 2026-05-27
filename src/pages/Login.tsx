import { type FormEvent, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import AuthInput from "../components/AuthInput";
import AuthShell from "../components/AuthShell";
import GoogleAuthButton from "../components/GoogleAuthButton";
import { getApiErrorMessage, login } from "../utils/api";
import { useToast } from "../components/Toast/useToast";
import {
  getEmailFieldError,
  getRequiredFieldError,
} from "../utils/formValidation";

type LoginForm = {
  email: string;
  password: string;
};

type LoginLocationState = {
  redirectTo?: string;
};

type LoginField = keyof LoginForm;

const initialTouchedFields: Record<LoginField, boolean> = {
  email: false,
  password: false,
};

function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { show } = useToast();
  const [form, setForm] = useState<LoginForm>({ email: "", password: "" });
  const [touchedFields, setTouchedFields] = useState(initialTouchedFields);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const redirectTo =
    (location.state as LoginLocationState | null)?.redirectTo || "/home";

  const fieldErrors: Record<LoginField, string> = {
    email: getEmailFieldError(form.email),
    password: getRequiredFieldError(form.password),
  };

  const getVisibleError = (field: LoginField) =>
    touchedFields[field] ? fieldErrors[field] : "";

  const markFieldAsTouched = (field: LoginField) => {
    setTouchedFields((currentFields) => ({
      ...currentFields,
      [field]: true,
    }));
  };

  const handleFieldChange = (field: LoginField, value: string) => {
    setForm((currentForm) => ({
      ...currentForm,
      [field]: value,
    }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTouchedFields({ email: true, password: true });

    if (Object.values(fieldErrors).some(Boolean)) {
      return;
    }

    setIsSubmitting(true);

    try {
      await login(form);
      
      // Confirmar el acceso mientras se completa la redirección.
      show({
        title: "Sesión iniciada correctamente",
        message: "Has ingresado a tu cuenta. Redirigiendo a tu resumen financiero...",
        type: "success",
        icon: "success",
        duration: 3500,
        actions: [
          {
            label: "Dismiss",
            variant: "link",
          }
        ]
      });

      navigate(redirectTo, { replace: true });
    } catch (error) {
      const errorMsg = getApiErrorMessage(error, "No pudimos iniciar sesion.");

      show({
        title: "Error de autenticación",
        message: errorMsg,
        type: "error",
        duration: 5000,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthShell
      titleId="login-title"
      title="Iniciar sesión"
      description="Vuelve a tu presupuesto personal para revisar gastos, ingresos y metas sin perder de vista lo importante."
      story="La app te ayuda a cuidar tu dinero día a día: organiza tus movimientos, muestra tu avance y te da claridad antes de tomar decisiones."
      storyAuthor="Presupuesto personal"
      storyRole="Cuidado diario de tus finanzas"
      footer={
        <>
          ¿Aún no tienes cuenta? <Link to="/signup">Crear cuenta</Link>
        </>
      }
    >
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <GoogleAuthButton>Iniciar con Google</GoogleAuthButton>

        <div className="auth-divider" aria-hidden="true">
          <span>O</span>
        </div>

        <AuthInput
          id="login-email"
          name="email"
          label="Correo electrónico"
          type="email"
          autoComplete="email"
          placeholder="hola@correo.com"
          value={form.email}
          error={getVisibleError("email")}
          onBlur={() => markFieldAsTouched("email")}
          onFocus={() => markFieldAsTouched("email")}
          onChange={(event) => handleFieldChange("email", event.target.value)}
        />

        <AuthInput
          id="login-password"
          name="password"
          label="Contraseña"
          type="password"
          autoComplete="current-password"
          placeholder="Ingresa tu contraseña"
          value={form.password}
          error={getVisibleError("password")}
          onBlur={() => markFieldAsTouched("password")}
          onFocus={() => markFieldAsTouched("password")}
          onChange={(event) => handleFieldChange("password", event.target.value)}
        />

        <div className="form-row">
          <label className="check-label" htmlFor="remember-session">
            <input id="remember-session" name="remember" type="checkbox" />
            Recordarme
          </label>
          <Link to="/reset-password">Olvidé mi contraseña</Link>
        </div>



        <button
          className="primary-action"
          type="submit"
          disabled={isSubmitting}
        >
          {isSubmitting ? "Ingresando..." : "Entrar"}
        </button>
      </form>
    </AuthShell>
  );
}

export default Login;
