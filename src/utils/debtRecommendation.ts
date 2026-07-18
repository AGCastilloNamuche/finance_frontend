import type { DebtPaymentStrategy } from "../types/budget.types";

export type { DebtPaymentStrategy };

export const DEBT_STRATEGY_LABELS: Record<DebtPaymentStrategy, string> = {
  avalanche: "Avalancha",
  snowball: "Bola de nieve",
  liquidity: "Liquidez",
  mixed: "Mixta",
};

export const DEBT_STRATEGY_DESCRIPTIONS: Record<DebtPaymentStrategy, string> = {
  avalanche: "Prioriza el crédito con mayor tasa para reducir intereses.",
  snowball: "Prioriza el crédito con menor saldo para cerrarlo antes.",
  liquidity: "Usa solo una parte del excedente y mantiene más efectivo libre.",
  mixed: "Balancea ahorro de intereses y efectivo disponible.",
};
