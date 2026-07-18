import { type ReactNode } from "react";
import { Link } from "react-router-dom";

import mascLogin from "../assets/masc_redito_login.png";
import mascOnboardingBudget from "../assets/masc_redito_onboarding_1.png";
import mascOnboardingBanks from "../assets/masc_redito_onboarding_2.png";
import mascOnboardingGmail from "../assets/masc_redito_onboarding_3.png";
import mascOnboardingWhatsapp from "../assets/masc_redito_onboarding_4.png";
import mascResetPassword from "../assets/masc_redito_reset_password.png";
import mascSignup from "../assets/masc_redito_signup.png";
import BrandLogo from "./BrandLogo";

export type AuthVariant = "login" | "signup" | "reset" | "budget" | "banks" | "gmail" | "telegram";

type AuthShellProps = {
  children: ReactNode;
  description: string;
  footer: ReactNode;
  story: string;
  storyAuthor: string;
  storyRole: string;
  title: string;
  titleId: string;
  variant: AuthVariant;
  logoTo?: string;
  visualBanks?: Array<{
    brand_color: string;
    code: string;
    id: string;
    logo_url: string;
    name: string;
  }>;
};

const variantCopy: Record<AuthVariant, { kicker: string; illustration: string }> = {
  login: {
    kicker: "Bienvenido de nuevo",
    illustration: "Panel financiero personal con presupuesto y movimientos",
  },
  signup: {
    kicker: "Comienza con Rédito",
    illustration: "Plan financiero con ahorro, presupuesto y metas",
  },
  reset: {
    kicker: "Recuperación segura",
    illustration: "Acceso protegido mediante un enlace enviado por correo",
  },
  budget: {
    kicker: "Paso 1 de 4 · Presupuesto",
    illustration: "Presupuesto base con ingresos y fecha de pago",
  },
  banks: {
    kicker: "Paso 2 de 4 · Tus bancos",
    illustration: "Selección segura de bancos utilizados por el usuario",
  },
  gmail: {
    kicker: "Paso 3 de 4 · Correo bancario",
    illustration: "Gmail conectado con movimientos financieros estructurados",
  },
  telegram: {
    kicker: "Paso 4 de 4 · Tu agente",
    illustration: "Agente financiero notificando movimientos por Telegram",
  },
};

const illustrationByVariant: Record<AuthVariant, string> = {
  login: mascLogin,
  signup: mascSignup,
  reset: mascResetPassword,
  budget: mascOnboardingBudget,
  banks: mascOnboardingBanks,
  gmail: mascOnboardingGmail,
  telegram: mascOnboardingWhatsapp,
};

function FinanceIllustration({ variant, banks = [] }: { variant: AuthVariant; banks?: AuthShellProps["visualBanks"] }) {
  return (
    <img
      alt={variantCopy[variant].illustration}
      className="auth-finance-illustration"
      data-bank-count={banks?.length ?? 0}
      src={illustrationByVariant[variant]}
    />
  );
}

function AuthShell({
  children,
  description,
  footer,
  story,
  storyAuthor,
  storyRole,
  title,
  titleId,
  variant,
  logoTo = "/login",
  visualBanks,
}: AuthShellProps) {
  return (
    <section className={`auth-experience auth-experience-${variant}`} aria-labelledby={titleId}>
      <div className="auth-experience-main">
        <Link className="auth-experience-logo" to={logoTo} aria-label="Ir al inicio">
          <BrandLogo />
        </Link>

        <div className="auth-experience-panel">
          <div className="auth-experience-heading">
            <span>{variantCopy[variant].kicker}</span>
            <h1 id={titleId}>{title}</h1>
            <p>{description}</p>
          </div>

          {children}
          <p className="auth-experience-footer">{footer}</p>
        </div>
      </div>

      <aside className="auth-experience-visual" aria-label="Beneficios de Rédito">
        <FinanceIllustration banks={visualBanks} variant={variant} />
        <div className="auth-experience-story">
          <span>{storyAuthor}</span>
          <h2>{story}</h2>
          <p>{storyRole}</p>
        </div>
      </aside>
    </section>
  );
}

export default AuthShell;
