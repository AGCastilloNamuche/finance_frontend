import { type FormEvent, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { getApiErrorMessage, login } from "../utils/api";

type LoginForm = {
  email: string;
  password: string;
};

type LoginLocationState = {
  redirectTo?: string;
};

function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState<LoginForm>({ email: "", password: "" });
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const redirectTo =
    (location.state as LoginLocationState | null)?.redirectTo || "/home";

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage("");
    setIsSubmitting(true);

    try {
      await login(form);
      navigate(redirectTo, { replace: true });
    } catch (error) {
      setErrorMessage(getApiErrorMessage(error, "No pudimos iniciar sesion."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="auth-panel" aria-labelledby="login-title">
      <div className="brand-block">
        <p className="eyebrow">Finance App</p>
        <h1 id="login-title">Iniciar sesión</h1>
        <p className="page-copy">
          Accede a tu panel para revisar movimientos, saldos y objetivos.
        </p>
      </div>

      <form className="auth-form" onSubmit={handleSubmit}>
        <label htmlFor="login-email">Correo electrónico</label>
        <input
          id="login-email"
          name="email"
          type="email"
          autoComplete="email"
          value={form.email}
          onChange={(event) =>
            setForm((currentForm) => ({
              ...currentForm,
              email: event.target.value,
            }))
          }
          required
        />

        <label htmlFor="login-password">Contraseña</label>
        <input
          id="login-password"
          name="password"
          type="password"
          autoComplete="current-password"
          value={form.password}
          onChange={(event) =>
            setForm((currentForm) => ({
              ...currentForm,
              password: event.target.value,
            }))
          }
          required
        />

        <div className="form-row">
          <label className="check-label" htmlFor="remember-session">
            <input id="remember-session" name="remember" type="checkbox" />
            Recordarme
          </label>
          <Link to="/reset-password">Olvidé mi contraseña</Link>
        </div>

        {errorMessage ? <p className="form-error">{errorMessage}</p> : null}

        <button
          className="primary-action"
          type="submit"
          disabled={isSubmitting}
        >
          {isSubmitting ? "Ingresando..." : "Entrar"}
        </button>
      </form>

      <p className="switch-copy">
        ¿Aún no tienes cuenta? <Link to="/signup">Crear cuenta</Link>
      </p>
    </section>
  );
}

export default Login;
