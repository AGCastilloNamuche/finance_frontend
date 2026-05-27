import { type ButtonHTMLAttributes } from "react";

type GoogleAuthButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;

function GoogleAuthButton({ children, ...buttonProps }: GoogleAuthButtonProps) {
  return (
    <button className="social-auth-button" type="button" {...buttonProps}>
      <svg
        className="google-icon"
        viewBox="0 0 24 24"
        role="img"
        aria-label="Google"
      >
        <path
          d="M21.805 10.023h-9.58v3.955h5.516c-.238 1.273-.964 2.35-2.056 3.075v2.552h3.322c1.944-1.79 3.064-4.428 3.064-7.55 0-.716-.064-1.407-.266-2.032Z"
          fill="#4285F4"
        />
        <path
          d="M12.225 22c2.775 0 5.103-.914 6.804-2.473l-3.322-2.552c-.923.618-2.103.986-3.482.986-2.674 0-4.94-1.781-5.75-4.176H3.039v2.63A10.265 10.265 0 0 0 12.225 22Z"
          fill="#34A853"
        />
        <path
          d="M6.475 13.785a6.04 6.04 0 0 1-.318-1.928c0-.668.115-1.315.318-1.928v-2.63H3.039A10.034 10.034 0 0 0 2 11.857c0 1.63.397 3.17 1.039 4.558l3.436-2.63Z"
          fill="#FBBC05"
        />
        <path
          d="M12.225 5.753c1.509 0 2.865.512 3.93 1.518l2.948-2.914C17.323 2.727 14.995 2 12.225 2a10.265 10.265 0 0 0-9.186 5.299l3.436 2.63c.81-2.395 3.076-4.176 5.75-4.176Z"
          fill="#EA4335"
        />
      </svg>
      <span>{children}</span>
    </button>
  );
}

export default GoogleAuthButton;
