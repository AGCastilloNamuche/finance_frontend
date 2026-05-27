import { type FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AuthInput from "../components/AuthInput";
import AuthShell from "../components/AuthShell";
import GoogleAuthButton from "../components/GoogleAuthButton";
import { getApiErrorMessage, signup } from "../utils/api";
import { useToast } from "../components/Toast/useToast";
import {
  getEmailFieldError,
  getRequiredFieldError,
} from "../utils/formValidation";

type SignupForm = {
  first_name: string;
  last_name: string;
  phone: string;
  email: string;
  address: string;
  password: string;
};

type SignupField = keyof SignupForm;

const initialTouchedFields: Record<SignupField, boolean> = {
  address: false,
  email: false,
  first_name: false,
  last_name: false,
  password: false,
  phone: false,
};

function Signup() {
  const navigate = useNavigate();
  const { show } = useToast();
  const [form, setForm] = useState<SignupForm>({
    first_name: "",
    last_name: "",
    phone: "",
    email: "",
    address: "",
    password: "",
  });
  const [touchedFields, setTouchedFields] = useState(initialTouchedFields);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fieldErrors: Record<SignupField, string> = {
    address: getRequiredFieldError(form.address),
    email: getEmailFieldError(form.email),
    first_name: getRequiredFieldError(form.first_name),
    last_name: getRequiredFieldError(form.last_name),
    password: getRequiredFieldError(form.password),
    phone: getRequiredFieldError(form.phone),
  };

  const getVisibleError = (field: SignupField) =>
    touchedFields[field] ? fieldErrors[field] : "";

  const markFieldAsTouched = (field: SignupField) => {
    setTouchedFields((currentFields) => ({
      ...currentFields,
      [field]: true,
    }));
  };

  const handleFieldChange = (field: SignupField, value: string) => {
    setForm((currentForm) => ({
      ...currentForm,
      [field]: value,
    }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTouchedFields({
      address: true,
      email: true,
      first_name: true,
      last_name: true,
      password: true,
      phone: true,
    });

    if (Object.values(fieldErrors).some(Boolean)) {
      return;
    }

    setIsSubmitting(true);

    try {
      await signup(form);
      
      show({
        title: "Cuenta creada con éxito",
        message: `¡Bienvenido a Rédito, ${form.first_name}! Se ha creado tu cuenta correctamente.`,
        type: "success",
        icon: "success",
        duration: 4000,
        actions: [
          {
            label: "Entendido",
            variant: "link"
          }
        ]
      });

      navigate("/home", { replace: true });
    } catch (error) {
      const errorMsg = getApiErrorMessage(error, "No pudimos crear la cuenta.");

      show({
        title: "Error de registro",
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
      titleId="signup-title"
      title="Crear cuenta"
      description="Empieza tu presupuesto personal con una cuenta lista para ordenar ingresos, gastos y objetivos de ahorro."
      story="Crea tu espacio financiero y convierte tus hábitos en información clara. La app te acompaña para cuidar cada pago, cada meta y cada decisión."
      storyAuthor="Nuevo presupuesto"
      storyRole="Tu plan financiero desde el primer día"
      footer={
        <>
          ¿Ya tienes cuenta? <Link to="/login">Iniciar sesión</Link>
        </>
      }
    >
      <form className="auth-form signup-form" onSubmit={handleSubmit} noValidate>
        <GoogleAuthButton>Registrarme con Google</GoogleAuthButton>

        <div className="auth-divider" aria-hidden="true">
          <span>O</span>
        </div>

        <div className="auth-field-grid">
          <AuthInput
            id="signup-first-name"
            name="first_name"
            label="Nombre"
            type="text"
            autoComplete="given-name"
            placeholder="Tu nombre"
            value={form.first_name}
            error={getVisibleError("first_name")}
            onBlur={() => markFieldAsTouched("first_name")}
            onFocus={() => markFieldAsTouched("first_name")}
            onChange={(event) =>
              handleFieldChange("first_name", event.target.value)
            }
          />

          <AuthInput
            id="signup-last-name"
            name="last_name"
            label="Apellido"
            type="text"
            autoComplete="family-name"
            placeholder="Tu apellido"
            value={form.last_name}
            error={getVisibleError("last_name")}
            onBlur={() => markFieldAsTouched("last_name")}
            onFocus={() => markFieldAsTouched("last_name")}
            onChange={(event) =>
              handleFieldChange("last_name", event.target.value)
            }
          />
        </div>

        <div className="auth-field-grid">
          <AuthInput
            id="signup-phone"
            name="phone"
            label="Teléfono"
            type="tel"
            autoComplete="tel"
            placeholder="Número de contacto"
            value={form.phone}
            error={getVisibleError("phone")}
            onBlur={() => markFieldAsTouched("phone")}
            onFocus={() => markFieldAsTouched("phone")}
            onChange={(event) => handleFieldChange("phone", event.target.value)}
          />

          <AuthInput
            id="signup-address"
            name="address"
            label="Dirección"
            type="text"
            autoComplete="street-address"
            placeholder="Ciudad o dirección"
            value={form.address}
            error={getVisibleError("address")}
            onBlur={() => markFieldAsTouched("address")}
            onFocus={() => markFieldAsTouched("address")}
            onChange={(event) =>
              handleFieldChange("address", event.target.value)
            }
          />
        </div>

        <AuthInput
          id="signup-email"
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
          id="signup-password"
          name="password"
          label="Contraseña"
          type="password"
          autoComplete="new-password"
          placeholder="Crea una contraseña"
          value={form.password}
          error={getVisibleError("password")}
          onBlur={() => markFieldAsTouched("password")}
          onFocus={() => markFieldAsTouched("password")}
          onChange={(event) => handleFieldChange("password", event.target.value)}
        />



        <button
          className="primary-action"
          type="submit"
          disabled={isSubmitting}
        >
          {isSubmitting ? "Registrando..." : "Registrarme"}
        </button>
      </form>
    </AuthShell>
  );
}

export default Signup;
