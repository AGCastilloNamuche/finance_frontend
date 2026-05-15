import { Link } from "react-router-dom";

function ResetPassword() {
  return (
    <section className="auth-panel" aria-labelledby="reset-title">
      <div className="brand-block">
        <p className="eyebrow">Finance App</p>
        <h1 id="reset-title">Restablecer contraseña</h1>
        <p className="page-copy">
          Ingresa tu correo y te enviaremos las instrucciones para recuperar el acceso.
        </p>
      </div>

      <form className="auth-form">
        <label htmlFor="reset-email">Correo electrónico</label>
        <input id="reset-email" name="email" type="email" autoComplete="email" />

        <Link className="primary-action" to="/login">
          Enviar instrucciones
        </Link>
      </form>

      <p className="switch-copy">
        ¿Recordaste tu contraseña? <Link to="/login">Volver al login</Link>
      </p>
    </section>
  );
}

export default ResetPassword;
