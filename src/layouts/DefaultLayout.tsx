import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { defaultNavigation } from "../navigation/default";
import { clearAllTokens } from "../utils/api";

function DefaultLayout() {
  const navigate = useNavigate();

  const handleLogout = () => {
    clearAllTokens();
    navigate("/login", { replace: true });
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">Finance App</div>

        <nav className="sidebar-nav" aria-label="Menú principal">
          {defaultNavigation.map((item) => (
            <NavLink
              className={({ isActive }) =>
                `nav-link${isActive ? " active" : ""}`
              }
              key={item.to}
              to={item.to}
            >
              <span className={`nav-link-icon ${item.icon}`} aria-hidden="true" />
              {item.title}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <span className="brand-mark">Panel financiero</span>
          <button className="secondary-action" type="button" onClick={handleLogout}>
            Salir
          </button>
        </header>

        <main className="app-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export default DefaultLayout;
