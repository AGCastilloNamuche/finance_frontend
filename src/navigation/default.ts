export const defaultNavigation = [
  {
    title: "Inicio",
    mobileTitle: "Inicio",
    to: "/home",
    icon: "home",
  },
  {
    title: "Presupuesto",
    mobileTitle: "Plan",
    to: "/budget/monthly",
    icon: "wallet",
  },
  {
    title: "Deudas",
    mobileTitle: "Deudas",
    to: "/debts",
    icon: "credit-card",
  },
  {
    title: "Cuentas y movimientos",
    mobileTitle: "Cuentas",
    to: "/accounts",
    icon: "list-details",
  },
  {
    title: "Metas",
    mobileTitle: "Metas",
    to: "/savings",
    icon: "pig-money",
  },
  {
    title: "Inversiones",
    mobileTitle: "Inversión",
    to: "/investments",
    icon: "trending-up",
  },
  {
    title: "Integraciones",
    mobileTitle: "Ajustes",
    to: "/settings",
    icon: "settings",
  },
] as const;
