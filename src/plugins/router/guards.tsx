import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { clearAllTokens, hasAuthTokens, getUserData } from "../../utils/api";

type GuardProps = {
  children: ReactNode;
};

export function AuthGuard({ children }: GuardProps) {
  const location = useLocation();

  if (!hasAuthTokens()) {
    clearAllTokens();

    return (
      <Navigate
        to="/login"
        replace
        state={{ redirectTo: location.pathname }}
      />
    );
  }

  const userData = getUserData();
  const isWallets = userData?.is_wallets;

  // Si no tiene wallets configurada y no está en la página de onboarding, redirigir a /onboarding
  if (!isWallets && location.pathname !== "/onboarding") {
    return (
      <Navigate
        to="/onboarding"
        replace
        state={{ redirectTo: location.pathname }}
      />
    );
  }

  // Si ya tiene wallets configurada e intenta entrar a /onboarding, redirigir a /home
  if (isWallets && location.pathname === "/onboarding") {
    return <Navigate to="/home" replace />;
  }

  return children;
}

export function GuestGuard({ children }: GuardProps) {
  if (hasAuthTokens()) {
    const userData = getUserData();
    const isWallets = userData?.is_wallets;

    // Si ya está autenticado pero no tiene configurada su billetera, forzar a ir a onboarding
    if (!isWallets) {
      return <Navigate to="/onboarding" replace />;
    }

    return <Navigate to="/home" replace />;
  }

  return children;
}
