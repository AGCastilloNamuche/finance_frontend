import type { MailboxProvider } from "../utils/integrationApi";

type MailboxProviderIconProps = {
  className?: string;
  provider: MailboxProvider;
};

export default function MailboxProviderIcon({
  className,
  provider,
}: MailboxProviderIconProps) {
  if (provider === "outlook") {
    return (
      <svg
        aria-label="Outlook"
        className={className}
        role="img"
        viewBox="0 0 32 32"
      >
        <path d="M28.6 6H17.2c-.77 0-1.4.63-1.4 1.4V10l6.8 4 6.8-4V7.4c0-.77-.63-1.4-1.4-1.4Z" fill="#0364B8" />
        <path d="M30 11.2 22.6 16l7.4 4.8V11.2Z" fill="#0A2767" />
        <path d="M15.8 10v12.6c0 .77.63 1.4 1.4 1.4h11.4c.77 0 1.4-.63 1.4-1.4V11.2L22.6 16 15.8 10Z" fill="#28A8EA" />
        <path d="M22.6 16 15.8 11v11.6c0 .77.63 1.4 1.4 1.4h5.4V16Z" fill="#0078D4" />
        <path d="M22.6 16v8h6c.77 0 1.4-.63 1.4-1.4V11.2L22.6 16Z" fill="#0A2767" opacity=".5" />
        <path d="M2 9.4 11.9 7.5c.66-.13 1.3.36 1.3 1.04v14.92c0 .68-.64 1.17-1.3 1.04L2 22.6V9.4Z" fill="#1490DF" />
        <path d="M7.3 12.6c-1.9 0-3.2 1.5-3.2 3.5s1.3 3.5 3.2 3.5 3.2-1.5 3.2-3.5-1.3-3.5-3.2-3.5Zm0 5.5c-1 0-1.6-.9-1.6-2s.6-2 1.6-2 1.6.9 1.6 2-.6 2-1.6 2Z" fill="#fff" />
      </svg>
    );
  }

  return (
    <svg
      aria-label="Gmail"
      className={className}
      role="img"
      viewBox="0 0 32 32"
    >
      <path d="M22.0515 8.523 16.0644 13.1954 9.9404 8.523v6.5502l6.055 4.7734 6.0561-4.5891V8.523Z" fill="#EA4335" />
      <path d="m23.6231 7.3864-1.5723 1.1365v6.7346l4.9475-3.7985V9.1707s-.6005-3.2681-3.3752-1.7843Z" fill="#FBBC05" />
      <path d="M22.0508 15.2575v8.7349h3.792s1.0791-.1111 1.1567-1.3411V11.459l-4.9487 3.7985Z" fill="#34A853" />
      <path d="M9.9401 8.524 8.3765 7.3938C5.6018 5.91 5 9.1769 5 9.1769v2.2882l4.9401 3.6016V8.524Z" fill="#C5221F" />
      <path d="M5 11.4668v11.1923c.0765 1.2313 1.1567 1.3412 1.1567 1.3412h3.7921l-.0087-8.9332L5 11.4668Z" fill="#4285F4" />
    </svg>
  );
}
