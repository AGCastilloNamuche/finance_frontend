import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { MailboxConnection } from "../utils/integrationApi";
import MailboxConnectionsCard from "./MailboxConnectionsCard";

const mailbox = (
  provider: MailboxConnection["provider"],
  id: string,
): MailboxConnection => ({
  id,
  provider,
  email:
    provider === "gmail" ? "personal@gmail.com" : "trabajo@outlook.com",
  status: "connected",
  is_mock: false,
  scopes:
    provider === "gmail"
      ? ["https://www.googleapis.com/auth/gmail.readonly"]
      : ["Mail.Read"],
  sync_mode: "poll",
  connected_at: "2026-07-17T20:00:00Z",
  revoked_at: null,
  watch_expiration: null,
  last_synced_at: "2026-07-17T23:00:00Z",
  last_error: "",
});

describe("MailboxConnectionsCard", () => {
  it("renders provider-specific cards and enforces the two-mailbox limit", () => {
    render(
      <MailboxConnectionsCard
        busy={false}
        mailboxes={[mailbox("gmail", "gmail-1"), mailbox("outlook", "outlook-1")]}
        onConnect={vi.fn()}
        onDisconnect={vi.fn()}
      />,
    );

    expect(screen.getByText("2 de 2 correos conectados")).toBeInTheDocument();
    expect(screen.getByText("personal@gmail.com")).toBeInTheDocument();
    expect(screen.getByText("trabajo@outlook.com")).toBeInTheDocument();
    expect(screen.getByLabelText("Gmail")).toBeInTheDocument();
    expect(screen.getByLabelText("Outlook")).toBeInTheDocument();
    expect(screen.queryByText("Agregar Gmail")).not.toBeInTheDocument();
    expect(screen.queryByText("Conectar Outlook")).not.toBeInTheDocument();
  });

  it("allows adding another provider and disconnecting by id", () => {
    const onConnect = vi.fn();
    const onDisconnect = vi.fn();
    const gmail = mailbox("gmail", "gmail-1");
    render(
      <MailboxConnectionsCard
        busy={false}
        mailboxes={[gmail]}
        onConnect={onConnect}
        onDisconnect={onDisconnect}
      />,
    );

    fireEvent.click(screen.getByText("Conectar Outlook"));
    fireEvent.click(screen.getByText("Desconectar"));

    expect(onConnect).toHaveBeenCalledWith("outlook");
    expect(onDisconnect).toHaveBeenCalledWith(gmail);
  });
});
