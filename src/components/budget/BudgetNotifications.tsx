import { useState, useEffect, useRef, useCallback } from "react";
import type { BudgetAlert } from "../../types/budget.types";
import TablerIcon from "../TablerIcon";

type BudgetNotificationsProps = {
  alerts: BudgetAlert[];
  loading?: boolean;
  onAction: (alert: BudgetAlert) => void;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
};

type TabFilter = "all" | "due" | "payments" | "credits" | "recommendations";

const notificationTabs: Array<{ key: TabFilter; label: string }> = [
  { key: "all", label: "Todas" },
  { key: "due", label: "Vencimientos" },
  { key: "payments", label: "Pagos" },
  { key: "credits", label: "Créditos" },
  { key: "recommendations", label: "Recomendaciones" },
];

export default function BudgetNotifications({
  alerts,
  loading = false,
  onAction,
  isOpen: controlledIsOpen,
  onOpenChange,
}: BudgetNotificationsProps) {
  const [localIsOpen, setLocalIsOpen] = useState(false);
  const isOpen = controlledIsOpen !== undefined ? controlledIsOpen : localIsOpen;

  const setIsOpen = useCallback(
    (open: boolean) => {
      if (onOpenChange) {
        onOpenChange(open);
      } else {
        setLocalIsOpen(open);
      }
    },
    [onOpenChange]
  );

  const [activeTab, setActiveTab] = useState<TabFilter>("all");
  const [showAll, setShowAll] = useState(false);

  const wrapperRef = useRef<HTMLDivElement>(null);

  // Close panel
  const handleClose = useCallback(() => {
    setIsOpen(false);
    setShowAll(false);
  }, [setIsOpen]);

  // Handle clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        handleClose();
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen, handleClose]);

  // Handle escape key press
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        handleClose();
      }
    }
    if (isOpen) {
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, handleClose]);

  // Filter logic
  const filteredAlerts = alerts.filter((alert) => {
    if (activeTab === "all") return true;
    if (activeTab === "due") {
      return (
        alert.type === "DUE_SOON" ||
        alert.type === "OVERDUE" ||
        alert.type === "MICRO_LOAN_OVERDUE" ||
        alert.type === "MICRO_LOAN_DUE_TODAY" ||
        alert.type === "MICRO_LOAN_DUE_TOMORROW" ||
        alert.type === "MICRO_LOAN_DUE_SOON"
      );
    }
    if (activeTab === "payments") {
      return (
        alert.type === "PAYMENT_INCOMPLETE" ||
        alert.type === "PAYMENT_NOT_REGISTERED" ||
        alert.type === "EXPENSE_EXCEEDED" ||
        alert.type === "INCOME_NOT_RECEIVED" ||
        alert.type === "MICRO_LOAN_PAYMENT_INCOMPLETE"
      );
    }
    if (activeTab === "credits") {
      return (
        alert.type === "CREDIT_EXTRA_PAYMENT_AVAILABLE" ||
        alert.type === "MICRO_LOAN_OVERDUE" ||
        alert.type === "MICRO_LOAN_DUE_TODAY" ||
        alert.type === "MICRO_LOAN_DUE_TOMORROW" ||
        alert.type === "MICRO_LOAN_DUE_SOON" ||
        alert.type === "MICRO_LOAN_PAYMENT_INCOMPLETE"
      );
    }
    if (activeTab === "recommendations") {
      return (
        alert.type === "AVAILABLE_REAL_GREATER_THAN_PROJECTED" ||
        alert.type === "SAVING_OPPORTUNITY"
      );
    }
    return true;
  });

  // Limit display to 10 unless showAll is true
  const displayedAlerts = showAll ? filteredAlerts : filteredAlerts.slice(0, 10);
  const hasMore = filteredAlerts.length > 10;

  // Icon selector based on alert type/priority
  const getAlertIcon = (type: string) => {
    switch (type) {
      case "DUE_SOON":
      case "OVERDUE":
      case "MICRO_LOAN_OVERDUE":
      case "MICRO_LOAN_DUE_TODAY":
      case "MICRO_LOAN_DUE_TOMORROW":
      case "MICRO_LOAN_DUE_SOON":
        return "calendar";
      case "PAYMENT_INCOMPLETE":
      case "PAYMENT_NOT_REGISTERED":
      case "EXPENSE_EXCEEDED":
      case "MICRO_LOAN_PAYMENT_INCOMPLETE":
        return "receipt";
      case "INCOME_NOT_RECEIVED":
        return "wallet";
      case "CREDIT_EXTRA_PAYMENT_AVAILABLE":
        return "credit-card";
      case "AVAILABLE_REAL_GREATER_THAN_PROJECTED":
      case "SAVING_OPPORTUNITY":
        return "pig-money";
      default:
        return "alert-triangle";
    }
  };

  const getActionLabel = (action: string | null | undefined) => {
    if (!action) return "";
    switch (action) {
      case "VIEW_LINE":
        return "Ver línea";
      case "REGISTER_PAYMENT":
        return "Pagar";
      case "REGISTER_INCOME":
        return "Cobrar";
      case "SIMULATE_EXTRA_PAYMENT":
        return "Simular";
      case "VIEW_RECOMMENDATION":
        return "Ver recomendación";
      default:
        return "Ir";
    }
  };

  const getAlertContext = (alert: BudgetAlert) => {
    if (alert.type.includes("MICRO_LOAN")) return "Micropréstamo";
    if (alert.type.includes("CREDIT")) return "Crédito";
    if (alert.type.includes("INCOME")) return "Ingreso";
    if (alert.type.includes("SAVING") || alert.type.includes("AVAILABLE")) {
      return "Recomendación";
    }
    if (alert.type.includes("PAYMENT") || alert.type.includes("EXPENSE")) return "Pago";
    return "Vencimiento";
  };

  const formatAlertDate = (date: string | null | undefined) => {
    if (!date) return "";
    const parsed = new Date(`${date}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return date;
    return parsed.toLocaleDateString("es-PE", { day: "numeric", month: "short" });
  };

  return (
    <div className="budget-notifications-wrapper" ref={wrapperRef}>
      <button
        type="button"
        className="budget-notifications-trigger"
        onClick={() => setIsOpen(!isOpen)}
        aria-label="Notificaciones de presupuesto"
        aria-expanded={isOpen}
      >
        <TablerIcon name="bell" size={20} />
        {alerts.length > 0 && (
          <span className="budget-notifications-badge">{alerts.length}</span>
        )}
      </button>

      {isOpen && (
        <>
        <div className="budget-notifications-backdrop" onClick={handleClose} />
        <div className="budget-notifications-panel" role="dialog" aria-label="Panel de notificaciones">
          <header className="budget-notifications-header">
            <h3>
              <span>Notificaciones</span>
              {alerts.length > 0 && <span className="count">{alerts.length}</span>}
            </h3>
            <button
              type="button"
              className="budget-notifications-close"
              onClick={handleClose}
              aria-label="Cerrar notificaciones"
            >
              <TablerIcon name="x" size={18} />
            </button>
          </header>

          <nav className="budget-notifications-tabs" aria-label="Filtrar notificaciones">
            {notificationTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                className={`budget-notifications-tab ${activeTab === tab.key ? "active" : ""}`}
                onClick={() => {
                  setActiveTab(tab.key);
                  setShowAll(false);
                }}
              >
                {tab.label}
              </button>
            ))}
          </nav>

          <div className="budget-notifications-list">
            {loading ? (
              <div className="budget-notifications-empty">Cargando...</div>
            ) : displayedAlerts.length === 0 ? (
              <div className="budget-notifications-empty">
                <TablerIcon name="bell" size={32} />
                <p>No tienes notificaciones en esta sección.</p>
              </div>
            ) : (
              displayedAlerts.map((alert) => (
                <div
                  key={alert.key || alert.id}
                  className={`budget-notifications-item ${alert.priority} ${alert.priority === "CRITICAL" || alert.priority === "HIGH" ? "unread" : ""}`}
                  onClick={() => {
                    onAction(alert);
                    handleClose();
                  }}
                >
                  <div className="budget-notifications-icon-wrap">
                    <TablerIcon name={getAlertIcon(alert.type)} size={18} />
                  </div>
                  <div className="budget-notifications-content">
                    <div className="budget-notifications-item-topline">
                      <span>{getAlertContext(alert)}</span>
                      <time>{formatAlertDate(alert.due_date) || "Ahora"}</time>
                    </div>
                    <strong className="budget-notifications-item-title">{alert.title}</strong>
                    <p className="budget-notifications-item-message">{alert.message}</p>
                    <div className="budget-notifications-meta">
                      <span className={`budget-notifications-priority ${alert.priority}`}>
                        {alert.priority === "CRITICAL"
                          ? "Crítica"
                          : alert.priority === "HIGH"
                            ? "Alta"
                            : alert.priority === "MEDIUM"
                              ? "Media"
                              : "Baja"}
                      </span>
                      {alert.action && (
                        <button
                          type="button"
                          className="budget-notifications-action-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            onAction(alert);
                            handleClose();
                          }}
                        >
                          {getActionLabel(alert.action)}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {hasMore && !showAll && (
            <footer className="budget-notifications-footer">
              <button
                type="button"
                className="budget-notifications-more-btn"
                onClick={() => setShowAll(true)}
              >
                Ver más ({filteredAlerts.length - 10} ocultas)
              </button>
            </footer>
          )}
        </div>
        </>
      )}
    </div>
  );
}
