import { type FormEvent, useEffect, useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import AuthInput from "../components/AuthInput";
import BrandLogo from "../components/BrandLogo";
import ThemeToggle from "../components/ThemeToggle";
import Autocomplete, { type AutocompleteOption } from "../components/Autocomplete";
import { useToast } from "../components/Toast/useToast";
import {
  clearAllTokens,
  getApiErrorMessage,
  getLaborRelationships,
  submitOnboarding,
  type LaborRelationship,
} from "../utils/api";

type OnboardingField = "relationship" | "grossAmount" | "executionDay";

const initialTouchedFields: Record<OnboardingField, boolean> = {
  relationship: false,
  grossAmount: false,
  executionDay: false,
};

function Onboarding() {
  const navigate = useNavigate();
  const { show } = useToast();
  const [laborRelationships, setLaborRelationships] = useState<LaborRelationship[]>([]);
  const [selectedRelationship, setSelectedRelationship] = useState<string>("");
  const [grossAmount, setGrossAmount] = useState<string>("");
  const [executionDay, setExecutionDay] = useState<string>("25");

  const autocompleteOptions = useMemo<AutocompleteOption[]>(() => {
    return laborRelationships.map((rel) => ({
      value: String(rel.id),
      label: rel.name,
      description: rel.description,
    }));
  }, [laborRelationships]);

  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [touchedFields, setTouchedFields] = useState<Record<OnboardingField, boolean>>(initialTouchedFields);

  useEffect(() => {
    let active = true;
    async function loadData() {
      try {
        const data = await getLaborRelationships();
        if (active) {
          setLaborRelationships(data);
        }
      } catch (error) {
        if (active) {
          const err = getApiErrorMessage(error, "Error al cargar relaciones laborales del servidor.");
          show({
            title: "Error al cargar datos",
            message: err,
            type: "error",
            duration: 5000,
          });
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }
    loadData();
    return () => {
      active = false;
    };
  }, [show]);

  const handleLogout = () => {
    clearAllTokens();
    navigate("/login", { replace: true });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTouchedFields({
      relationship: true,
      grossAmount: true,
      executionDay: true,
    });

    const errors = getFieldErrors();
    if (errors.relationship || errors.grossAmount || errors.executionDay) {
      return;
    }

    const amountNum = parseFloat(grossAmount);
    const dayNum = parseInt(executionDay, 10);

    setSubmitting(true);
    const payload = {
      gross_amount: amountNum,
      labor_relationship: selectedRelationship,
      execution_day: dayNum,
    };

    try {
      await submitOnboarding(payload);
      show({
        title: "¡Configuración completada!",
        message: "Tu presupuesto base ha sido registrado con éxito. ¡Comencemos!",
        type: "success",
        icon: "success",
        duration: 4000,
        actions: [
          {
            label: "Entendido",
            variant: "link",
          }
        ]
      });
      navigate("/home", { replace: true });
    } catch (error) {
      const err = getApiErrorMessage(error, "No se pudo registrar la información de tu presupuesto.");
      show({
        title: "Error de configuración",
        message: err,
        type: "error",
        duration: 5000,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const getFieldErrors = () => {
    const errors = { relationship: "", grossAmount: "", executionDay: "" };

    const selectedRelationshipOption = autocompleteOptions.find(
      (option) => String(option.value) === selectedRelationship
    );
    if (!selectedRelationshipOption) {
      errors.relationship = "Debes seleccionar un tipo de relación laboral válido.";
    }

    const amt = parseFloat(grossAmount);
    if (!grossAmount) {
      errors.grossAmount = "El salario bruto es obligatorio.";
    } else if (isNaN(amt) || amt <= 0) {
      errors.grossAmount = "El salario bruto debe ser un monto mayor a cero.";
    }

    const day = parseInt(executionDay, 10);
    if (!executionDay) {
      errors.executionDay = "El día de pago es obligatorio.";
    } else if (isNaN(day) || day < 1 || day > 31) {
      errors.executionDay = "El día de pago debe estar entre 1 y 31.";
    }

    return errors;
  };

  const fieldErrors = getFieldErrors();

  const getVisibleError = (field: OnboardingField) => {
    return touchedFields[field] ? fieldErrors[field] : "";
  };

  const markFieldAsTouched = (field: OnboardingField) => {
    setTouchedFields((current) => ({
      ...current,
      [field]: true,
    }));
  };

  if (loading) {
    return (
      <div className="onboarding-loading">
        <div className="spinner"></div>
        <p>Cargando información del sistema financiero...</p>
      </div>
    );
  }

  return (
    <div className="onboarding-layout">
      <header className="onboarding-header">
        <div className="brand" style={{ display: "flex", alignItems: "center" }}>
          <BrandLogo style={{ height: "26px", objectFit: "contain" }} />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <ThemeToggle />
          <button className="logout-btn" onClick={handleLogout} type="button">
            Cerrar sesión
          </button>
        </div>
      </header>

      <main className="onboarding-container">
        <div className="onboarding-card">
          <div className="onboarding-intro">
            <span className="eyebrow">Paso obligatorio</span>
            <h1>Configura tu presupuesto base</h1>
            <p className="page-copy">
              Para poder ofrecerte reportes de tus ingresos netos y calcular el dinero
              disponible para tus metas, necesitamos conocer tu salario y tipo de contrato.
            </p>
          </div>

          <form className="auth-form onboarding-form" onSubmit={handleSubmit} noValidate>
            
            <div style={{ marginBottom: "20px" }}>
              <Autocomplete
                id="labor-relationship"
                label="Tipo de relación laboral"
                options={autocompleteOptions}
                value={selectedRelationship}
                onChange={(val) => {
                  setSelectedRelationship(String(val));
                  markFieldAsTouched("relationship");
                }}
                placeholder="Busca o selecciona tu tipo de contrato..."
                error={getVisibleError("relationship")}
                required
              />
            </div>

            <AuthInput
              id="gross-amount"
              name="gross_amount"
              label="Ingreso bruto mensual (S/)"
              type="number"
              inputMode="decimal"
              step="0.01"
              placeholder="Ej. 3500.00"
              value={grossAmount}
              error={getVisibleError("grossAmount")}
              onBlur={() => markFieldAsTouched("grossAmount")}
              onFocus={() => markFieldAsTouched("grossAmount")}
              onChange={(e) => setGrossAmount(e.target.value)}
              required
            />

            <AuthInput
              id="execution-day"
              name="execution_day"
              label="Día de pago del mes"
              type="number"
              inputMode="numeric"
              min="1"
              max="31"
              placeholder="Ej. 25"
              value={executionDay}
              error={getVisibleError("executionDay")}
              onBlur={() => markFieldAsTouched("executionDay")}
              onFocus={() => markFieldAsTouched("executionDay")}
              onChange={(e) => setExecutionDay(e.target.value)}
              required
            />



            <button
              className="primary-action onboarding-submit-btn"
              type="submit"
              disabled={submitting}
            >
              {submitting ? "Configurando tu billetera..." : "Finalizar configuración"}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}

export default Onboarding;
