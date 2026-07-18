import type { TablerIconName } from "../components/TablerIcon";
import type {
  BudgetLineFinancialStatus,
  BudgetItemStatus,
  BudgetLineItem,
  BudgetSection,
  DueStatus,
  MoneyValue,
} from "../types/budget.types";
import { formatMoney, parseMoney } from "./budgetFormatters";

export const budgetStatusMap: Record<
  BudgetLineFinancialStatus,
  {
    label: string;
    chipClass: string;
    progressClass: string;
  }
> = {
  PAGADO: {
    label: "Pagado",
    chipClass: "is-paid",
    progressClass: "is-paid",
  },
  A_FAVOR: {
    label: "A favor",
    chipClass: "is-favorable",
    progressClass: "is-favorable",
  },
  PARCIAL: {
    label: "Parcial",
    chipClass: "is-partial",
    progressClass: "is-partial",
  },
  VENCE_PRONTO: {
    label: "Vence pronto",
    chipClass: "is-soon",
    progressClass: "is-soon",
  },
  VENCIDO: {
    label: "Vencido",
    chipClass: "is-overdue",
    progressClass: "is-overdue",
  },
  EXCEDIDO: {
    label: "Excedido",
    chipClass: "is-exceeded",
    progressClass: "is-exceeded",
  },
  PENDIENTE: {
    label: "Pendiente",
    chipClass: "is-pending",
    progressClass: "is-pending",
  },
};

export const getProgress = (item: BudgetLineItem) =>
  Math.min(100, Math.max(0, Number(item.progress_percent) || 0));

export const getProgressTone = (item: BudgetLineItem) => {
  if (item.financial_status === "EXCEDIDO" || item.financial_status === "A_FAVOR") {
    return "over";
  }
  if (item.financial_status === "PAGADO") return "complete";
  if (item.financial_status === "PARCIAL") return "advanced";
  return "starting";
};

export const getItemStatus = (
  section: BudgetSection,
  item: BudgetLineItem,
): BudgetItemStatus => {
  const amountCopy = (value: MoneyValue) => formatMoney(Math.abs(parseMoney(value)));

  switch (item.financial_status) {
    case "A_FAVOR":
      return {
        key: "favorable",
        label: "A favor",
        cardTone: "done",
        summary: section.is_income
          ? `${amountCopy(item.pending_amount)} adicional`
          : `${amountCopy(item.pending_amount)} disponible`,
      };
    case "EXCEDIDO":
      return {
        key: "exceeded",
        label: "Excedido",
        cardTone: "risk",
        summary: `${amountCopy(item.pending_amount)} sobre plan`,
      };
    case "PAGADO":
      return {
        key: "paid",
        label:
          section.is_income
            ? "Recibido"
            : section.key === "saving" || section.key === "investment"
              ? "Aportado"
              : "Pagado",
        cardTone: "done",
        summary:
          section.is_income
            ? "Ingreso completado"
            : section.key === "saving" || section.key === "investment"
              ? "Meta aportada"
              : "Pago completado",
      };
    case "VENCIDO":
      return {
        key: "overdue",
        label: "Vencido",
        cardTone: "risk",
        summary: `${amountCopy(item.pending_amount)} pendiente`,
      };
    case "VENCE_PRONTO":
      return {
        key: "soon",
        label: "Vence pronto",
        cardTone: "progress",
        summary: `${amountCopy(item.pending_amount)} pendiente`,
      };
    case "PARCIAL":
      return {
        key: "partial",
        label: "Parcial",
        cardTone: "progress",
        summary: section.is_income
          ? `${amountCopy(item.pending_amount)} por recibir`
          : `${amountCopy(item.pending_amount)} por completar`,
      };
    case "PENDIENTE":
    default:
      return {
        key: "pending",
        label: "Pendiente",
        cardTone: "todo",
        summary: section.is_income ? "Aún no recibido" : "Aún no registrado",
      };
  }
};

export const getDueStatus = (
  dueDate: string,
  status: BudgetItemStatus,
): DueStatus => {
  if (status.key === "paid") return { key: "settled", label: "Pagado" };

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(`${dueDate}T00:00:00`);
  const days = Math.ceil((due.getTime() - today.getTime()) / 86_400_000);

  if (days < 0) {
    return { key: "overdue", label: `Vencido hace ${Math.abs(days)} día(s)` };
  }
  if (days === 0) return { key: "soon", label: "Vence hoy" };
  if (days <= 7) {
    return { key: "soon", label: `Vence pronto: ${days} día(s)` };
  }
  return { key: "scheduled", label: `Faltan ${days} día(s)` };
};

export const getSectionIcon = (sectionKey: string): TablerIconName => {
  if (sectionKey === "income") return "cash";
  if (sectionKey === "bill") return "receipt";
  if (sectionKey === "expense") return "receipt-2";
  if (sectionKey === "credit") return "credit-card";
  if (sectionKey === "saving") return "pig-money";
  if (sectionKey === "investment") return "target";
  return "wallet";
};

export const getActualLabel = (section: BudgetSection) => {
  if (section.is_income) return "Recibido";
  if (section.key === "bill" || section.key === "credit") return "Pagado";
  if (section.key === "expense") return "Gastado";
  if (section.key === "saving" || section.key === "investment") return "Aportado";
  return "Ejecutado";
};

export const getRemainingLabel = (section: BudgetSection) => {
  if (section.is_income) return "Por recibir";
  if (section.key === "bill" || section.key === "credit") return "Por pagar";
  if (section.key === "expense") return "Disponible";
  if (section.key === "saving" || section.key === "investment") {
    return "Por completar";
  }
  return "Pendiente";
};

export const getCardRecordLabels = (section: BudgetSection) => {
  if (section.is_income) {
    return {
      planned: "Añadir previsto",
      actual: "Añadir recibido",
      button: "Registrar ingreso",
    };
  }
  if (section.key === "bill") {
    return {
      planned: "Añadir previsto",
      actual: "Añadir pago",
      button: "Registrar pago",
    };
  }
  if (section.key === "expense") {
    return {
      planned: "Añadir presupuesto",
      actual: "Añadir gasto",
      button: "Registrar gasto",
    };
  }
  return {
    planned: "Añadir planificado",
    actual: "Añadir real",
    button: "Registrar monto",
  };
};
