import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { clearAllTokens, hasAuthTokens } from "../../utils/api";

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

  return children;
}

export function GuestGuard({ children }: GuardProps) {
  if (hasAuthTokens()) {
    return <Navigate to="/home" replace />;
  }

  return children;
}
