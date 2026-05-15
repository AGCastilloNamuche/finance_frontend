import { type FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getApiErrorMessage, signup } from "../utils/api";

type SignupForm = {
  first_name: string;
  last_name: string;
  phone: string;
  email: string;
  address: string;
  password: string;
};

function Signup() {
  const navigate = useNavigate();
  const [form, setForm] = useState<SignupForm>({
    first_name: "",
    last_name: "",
    phone: "",
    email: "",
    address: "",
    password: "",
  });
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage("");
    setIsSubmitting(true);

    try {
      await signup(form);
      navigate("/home", { replace: true });
    } catch (error) {
      setErrorMessage(getApiErrorMessage(error, "No pudimos crear la cuenta."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="auth-panel" aria-labelledby="signup-title">
      <div className="brand-block">
        <p className="eyebrow">Finance App</p>
        <h1 id="signup-title">Crear cuenta</h1>
        <p className="page-copy">
          Registra tus datos para comenzar a organizar tus finanzas.
        </p>
      </div>

      <form className="auth-form" onSubmit={handleSubmit}>
        <label htmlFor="signup-first-name">Nombre</label>
        <input
          id="signup-first-name"
          name="first_name"
          type="text"
          autoComplete="first_name"
          value={form.first_name}
          onChange={(event) =>
            setForm((currentForm) => ({
              ...currentForm,
              first_name: event.target.value,
            }))
          }
          required
        />

        <label htmlFor="signup-last-name">Apellido</label>
        <input
          id="signup-last-name"
          name="last_name"
          type="text"
          autoComplete="last_name"
          value={form.last_name}
          onChange={(event) =>
            setForm((currentForm) => ({
              ...currentForm,
              last_name: event.target.value,
            }))
          }
          required
        />

        <label htmlFor="signup-phone">Telefono</label>
        <input
          id="signup-phone"
          name="phone"
          type="text"
          autoComplete="phone"
          value={form.phone}
          onChange={(event) =>
            setForm((currentForm) => ({
              ...currentForm,
              phone: event.target.value,
            }))
          }
          required
        />

        <label htmlFor="signup-address">Direccion</label>
        <input
          id="signup-address"
          name="address"
          type="text"
          autoComplete="address"
          value={form.address}
          onChange={(event) =>
            setForm((currentForm) => ({
              ...currentForm,
              address: event.target.value,
            }))
          }
          required
        />

        <label htmlFor="signup-email">Correo electrónico</label>
        <input
          id="signup-email"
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

        <label htmlFor="signup-password">Contraseña</label>
        <input
          id="signup-password"
          name="password"
          type="password"
          autoComplete="new-password"
          value={form.password}
          onChange={(event) =>
            setForm((currentForm) => ({
              ...currentForm,
              password: event.target.value,
            }))
          }
          required
        />

        {errorMessage ? <p className="form-error">{errorMessage}</p> : null}

        <button
          className="primary-action"
          type="submit"
          disabled={isSubmitting}
        >
          {isSubmitting ? "Registrando..." : "Registrarme"}
        </button>
      </form>

      <p className="switch-copy">
        ¿Ya tienes cuenta? <Link to="/login">Iniciar sesión</Link>
      </p>
    </section>
  );
}

export default Signup;
