import { useCallback, useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { defaultNavigation } from "../navigation/default";
import {
  clearAllTokens,
  getUserData,
  type UserData,
} from "../utils/api";
import { getBudgetAlerts, getMonthlyBudget } from "../utils/budgetApi";
import type { BudgetAlert } from "../types/budget.types";
import {
  getThemeMode,
  setThemeMode as persistThemeMode,
  type ThemeMode,
} from "../utils/theme";
import BrandLogo from "../components/BrandLogo";
import TablerIcon from "../components/TablerIcon";
import BudgetNotifications from "../components/budget/BudgetNotifications";

const themeOptions: Array<{
  icon: "sun" | "moon" | "device-desktop";
  label: string;
  value: ThemeMode;
}> = [
  { icon: "sun", label: "Claro", value: "light" },
  { icon: "moon", label: "Oscuro", value: "dark" },
  { icon: "device-desktop", label: "Sistema", value: "system" },
];

function DefaultLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const userMenuRef = useRef<HTMLDivElement>(null);
  const themeMenuRef = useRef<HTMLDivElement>(null);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isThemeMenuOpen, setIsThemeMenuOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => getThemeMode());
  const [alerts, setAlerts] = useState<BudgetAlert[]>([]);
  const [isAlertsLoading, setIsAlertsLoading] = useState(false);
  const [userData, setUserData] = useState<UserData | null>(() => getUserData());
  const userInitials = `${userData?.first_name?.[0] ?? "R"}${userData?.last_name?.[0] ?? "D"}`.toUpperCase();
  const themeIcon =
    themeMode === "light" ? "sun" : themeMode === "dark" ? "moon" : "sun-moon";

  const handleLogout = () => {
    clearAllTokens();
    navigate("/login", { replace: true });
  };

  const handleThemeSelect = (selectedMode: ThemeMode) => {
    setThemeMode(selectedMode);
    persistThemeMode(selectedMode);
    setIsThemeMenuOpen(false);
  };

  const loadCurrentBudgetAlerts = useCallback(async () => {
    const today = new Date();
    setIsAlertsLoading(true);
    try {
      const budget = await getMonthlyBudget(today.getFullYear(), today.getMonth() + 1);
      const nextAlerts = await getBudgetAlerts(budget.id);
      setAlerts(nextAlerts);
    } catch {
      setAlerts([]);
    } finally {
      setIsAlertsLoading(false);
    }
  }, []);

  const handleAlertAction = useCallback(
    (alert: BudgetAlert) => {
      const state =
        alert.line_id || alert.item_id
          ? { highlightLineId: alert.line_id ?? alert.item_id, action: alert.action }
          : undefined;
      navigate("/budget/monthly", { state });
    },
    [navigate],
  );

  useEffect(() => {
    const handleUserDataUpdated = (event: Event) => {
      const updatedUser = (event as CustomEvent<UserData>).detail;
      setUserData(updatedUser || getUserData());
    };

    window.addEventListener("redito:user-data-updated", handleUserDataUpdated);
    return () =>
      window.removeEventListener(
        "redito:user-data-updated",
        handleUserDataUpdated,
      );
  }, []);

  useEffect(() => {
    if (!isUserMenuOpen) return;

    const handleOutsideClick = (event: MouseEvent) => {
      if (
        userMenuRef.current &&
        !userMenuRef.current.contains(event.target as Node)
      ) {
        setIsUserMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [isUserMenuOpen]);

  useEffect(() => {
    if (!isThemeMenuOpen) return;

    const handleOutsideClick = (event: MouseEvent) => {
      if (
        themeMenuRef.current &&
        !themeMenuRef.current.contains(event.target as Node)
      ) {
        setIsThemeMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [isThemeMenuOpen]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadCurrentBudgetAlerts();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadCurrentBudgetAlerts, location.pathname]);

  return (
    <div className="app-shell modern-shell">
      <header className="topbar modern-topbar">
        <NavLink className="topbar-brand" to="/home" aria-label="Ir al inicio">
          <BrandLogo />
        </NavLink>

        <div className="topbar-actions" ref={userMenuRef}>
          <BudgetNotifications
            alerts={alerts}
            loading={isAlertsLoading}
            onAction={handleAlertAction}
            isOpen={isNotificationsOpen}
            onOpenChange={(open) => {
              setIsNotificationsOpen(open);
              if (open) {
                setIsUserMenuOpen(false);
                setIsThemeMenuOpen(false);
              }
            }}
          />
          <button
            className="user-chip"
            type="button"
            onClick={() => {
              setIsThemeMenuOpen(false);
              setIsNotificationsOpen(false);
              setIsUserMenuOpen((current) => !current);
            }}
            aria-expanded={isUserMenuOpen}
            aria-haspopup="menu"
          >
            <span className="user-avatar" aria-hidden="true">{userInitials}</span>
            {/* <span>{userData?.first_name || "Usuario"}</span> */}
          </button>

          {isUserMenuOpen ? (
            <div className="user-menu" role="menu">
              <div className="flex items-center justify-center flex-col gap-1 mb-1" role="presentation">
                <div className="user-avatar" aria-hidden="true">{userInitials}</div>
                <div className="text-center font-bold">{ userData?.first_name || "Usuario"} {userData?.last_name || ""}</div>
              </div>
              <button type="button" role="menuitem">
                <TablerIcon name="user" />
                Perfil
              </button>
              <button type="button" role="menuitem" onClick={handleLogout}>
                <TablerIcon name="logout" />
                Salir
              </button>
            </div>
          ) : null}
        </div>
      </header>

      <aside className="utility-rail" aria-label="Accesos rápidos">
        <nav>
          {defaultNavigation.map((item) => (
            <NavLink
              className={({ isActive }) =>
                `rail-link${isActive ? " active" : ""}`
              }
              key={item.to}
              to={item.to}
              aria-label={item.title}
            >
              <TablerIcon name={item.icon} />
              <span className="rail-link-label">{item.mobileTitle}</span>
            </NavLink>
          ))}
        </nav>
        <div className="rail-bottom" ref={themeMenuRef}>
          <button
            className={`rail-link rail-theme-trigger${isThemeMenuOpen ? " active" : ""}`}
            type="button"
            aria-label="Cambiar tema"
            aria-expanded={isThemeMenuOpen}
            aria-haspopup="menu"
            onClick={() => {
              setIsUserMenuOpen(false);
              setIsNotificationsOpen(false);
              setIsThemeMenuOpen((current) => !current);
            }}
          >
            <TablerIcon name={themeIcon} />
          </button>
          <div
            className={`rail-theme-menu${isThemeMenuOpen ? " open" : ""}`}
            role="menu"
            aria-hidden={!isThemeMenuOpen}
          >
            {themeOptions.map((option) => (
              <button
                type="button"
                role="menuitemradio"
                aria-checked={themeMode === option.value}
                className={themeMode === option.value ? "active" : ""}
                key={option.value}
                onClick={() => handleThemeSelect(option.value)}
                tabIndex={isThemeMenuOpen ? 0 : -1}
              >
                <TablerIcon name={option.icon} />
                <span>{option.label}</span>
              </button>
            ))}
          </div>
        </div>
      </aside>

      <div className="app-main">
        <main className="app-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export default DefaultLayout;
