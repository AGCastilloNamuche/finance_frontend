import { type ReactNode } from "react";
import { Link } from "react-router-dom";
import BrandLogo from "./BrandLogo";

type AuthShellProps = {
  children: ReactNode;
  description: string;
  footer: ReactNode;
  story: string;
  storyAuthor: string;
  storyRole: string;
  title: string;
  titleId: string;
};

function BudgetIllustration() {
  return (
    <svg
      className="auth-illustration"
      viewBox="0 0 760 500"
      role="img"
      aria-labelledby="budget-illustration-title"
    >
      <title id="budget-illustration-title">
        Ilustración de presupuesto personal
      </title>
      <path
        d="M42 424 142 306l110 36 118-140 132 72 92-132 124 96"
        fill="none"
        stroke="#ff8a28"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="9"
      />
      <path
        d="M70 272h136v190H70z"
        fill="#dcece7"
        stroke="#285766"
        strokeLinejoin="round"
        strokeWidth="7"
      />
      <path
        d="M110 310h64M110 346h64M110 382h64"
        fill="none"
        stroke="#285766"
        strokeLinecap="round"
        strokeWidth="7"
      />
      <path
        d="M226 222h168v240H226z"
        fill="#fffdf4"
        stroke="#285766"
        strokeLinejoin="round"
        strokeWidth="7"
      />
      <path
        d="M264 274h92M264 314h92M264 354h92M264 394h92"
        fill="none"
        stroke="#285766"
        strokeLinecap="round"
        strokeWidth="7"
      />
      <path
        d="M426 148h142v314H426z"
        fill="#fff5d9"
        stroke="#285766"
        strokeLinejoin="round"
        strokeWidth="7"
      />
      <path
        d="M466 206v36M498 194v48M530 218v24M466 286v36M498 274v48M530 298v24"
        fill="none"
        stroke="#285766"
        strokeLinecap="round"
        strokeWidth="7"
      />
      <path
        d="M596 254h132v208H596z"
        fill="#e5f3ee"
        stroke="#285766"
        strokeLinejoin="round"
        strokeWidth="7"
      />
      <path
        d="M634 308h56M634 348h56M634 388h56"
        fill="none"
        stroke="#285766"
        strokeLinecap="round"
        strokeWidth="7"
      />
      <path
        d="M318 382c0-42 33-76 74-76h36c41 0 74 34 74 76v80H318z"
        fill="#ffdcd2"
        stroke="#285766"
        strokeLinejoin="round"
        strokeWidth="7"
      />
      <path
        d="M368 360h84M368 400h84"
        fill="none"
        stroke="#285766"
        strokeLinecap="round"
        strokeWidth="7"
      />
      <circle
        cx="618"
        cy="410"
        r="48"
        fill="#fffdf4"
        stroke="#285766"
        strokeWidth="7"
      />
      <path
        d="M618 378v64M592 404l26 24 28-28"
        fill="none"
        stroke="#285766"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="7"
      />
    </svg>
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
}: AuthShellProps) {
  return (
    <section className="auth-shell" aria-labelledby={titleId}>
      <div className="auth-main">
        <div className="auth-topbar">
          <Link
            className="auth-logo"
            to="/login"
            aria-label="Ir al inicio de sesión"
          >
            <BrandLogo />
          </Link>
        </div>

        <div className="auth-panel">
          <div className="auth-heading">
            <h1 id={titleId}>{title}</h1>
            <p>{description}</p>
          </div>

          {children}
          <p className="switch-copy">{footer}</p>
        </div>
      </div>

      <aside className="auth-story" aria-label="Mensaje de la aplicación">
        <div className="story-content">
          <span className="quote-mark" aria-hidden="true">
            &ldquo;
          </span>
          <p className="story-quote">{story}</p>
          <span className="quote-mark quote-mark-end" aria-hidden="true">
            &rdquo;
          </span>

          <div className="story-author">
            <span className="author-avatar" aria-hidden="true">
              RD
            </span>
            <span>
              <strong>{storyAuthor}</strong>
              <small>{storyRole}</small>
            </span>
          </div>
        </div>

        <BudgetIllustration />
      </aside>
    </section>
  );
}

export default AuthShell;
