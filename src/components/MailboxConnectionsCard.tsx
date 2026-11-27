import {
  IconChecks,
  IconMessageChatbot,
  IconRefresh,
  IconTrash,
} from "@tabler/icons-react";

import {
  isUsableMailboxConnection,
  MAX_MAILBOX_CONNECTIONS,
  type MailboxConnection,
  type MailboxProvider,
} from "../utils/integrationApi";
import MailboxProviderIcon from "./MailboxProviderIcon";

type MailboxConnectionsCardProps = {
  busy: boolean;
  mailboxes: MailboxConnection[];
  onConnect: (provider: MailboxProvider) => void;
  onDisconnect: (connection: MailboxConnection) => void;
};

const providerName = (provider: MailboxProvider) =>
  provider === "outlook" ? "Outlook" : "Gmail";

export default function MailboxConnectionsCard({
  busy,
  mailboxes,
  onConnect,
  onDisconnect,
}: MailboxConnectionsCardProps) {
  const canAdd = mailboxes.length < MAX_MAILBOX_CONNECTIONS;

  return (
    <article
      id="correo"
      className="rounded-4xl bg-white  border border-gray-100  dark:border-[#3b3b42] dark:bg-[#29292e] p-5 shadow-card sm:p-6"
    >
      <div className="mb-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-blue-50 text-blue-600 shadow-sm dark:bg-[#3c78ff2e]">
            <IconMessageChatbot />
          </div>
          <div>
            <h2 className="text-xl font-[400]! text-redito-navy">
              Sincronización de correo
            </h2>
            <p className="text-sm font-[300]">
              {mailboxes.length} de {MAX_MAILBOX_CONNECTIONS} correos conectados
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-3">
        {mailboxes.map((connection) => {
          const connected = isUsableMailboxConnection(connection);
          return (
            <div
              className="rounded-3xl border border-slate-200 bg-slate-50 p-4 dark:border-[#3b3b42] dark:bg-[#2f2f33]"
              key={connection.id}
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-4">
                  <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white p-2.5 shadow-sm ring-1 ring-slate-200 dark:bg-[#242429] dark:ring-[#44444c]">
                    <MailboxProviderIcon
                      className="h-full w-full"
                      provider={connection.provider}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-bold text-redito-navy">
                        {providerName(connection.provider)}
                      </p>
                      {connected ? (
                        <IconChecks
                          aria-label="Conectado"
                          className="text-emerald-500!"
                          size={9}
                          stroke={1}
                        />
                      ) : (
                        <IconRefresh
                          aria-label="Requiere reconexión"
                          className="text-amber-500"
                          size={16}
                        />
                      )}
                    </div>
                    <p className="truncate text-sm text-slate-500 dark:text-[#a6a6b0]">
                      {connection.email}
                    </p>
                    <p className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      {connected
                        ? "Lectura activa"
                        : "Requiere volver a autorizar"}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  {!connected ? (
                    <button
                      className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-blue-200 bg-white px-3 py-2.5 text-blue-600 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#242429]"
                      disabled={busy}
                      onClick={() => onConnect(connection.provider)}
                      type="button"
                    >
                      <IconRefresh size={15} />
                      <span className="text-xs font-semibold">Reconectar</span>
                    </button>
                  ) : null}
                  <button
                    className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#ffe4e3] px-3 py-2.5 text-[#ff4d51] hover:bg-[#ffc0c1] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#52384c] dark:hover:bg-[#7c3e4e]"
                    disabled={busy}
                    onClick={() => onDisconnect(connection)}
                    type="button"
                  >
                    <IconTrash size={15} stroke={1.6} />
                    <span className="text-xs font-semibold">Desconectar</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}

        {!mailboxes.length ? (
          <div className="rounded-3xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500 dark:border-[#45454d]">
            Conecta tu primer correo para que el agente detecte movimientos
            bancarios.
          </div>
        ) : null}
      </div>

      {canAdd ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {(["outlook", "gmail"] as MailboxProvider[]).map((provider) => (
            <button
              className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-600 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#45454d] dark:bg-[#242429] dark:text-[#c4c4cc]"
              disabled={busy}
              key={provider}
              onClick={() => onConnect(provider)}
              type="button"
            >
              <MailboxProviderIcon className="h-6 w-6" provider={provider} />
              {provider === "outlook" ? "Conectar Outlook" : "Agregar Gmail"}
            </button>
          ))}
        </div>
      ) : (
        <p className="mt-4! rounded-2xl bg-[#f4f3ff] px-4 py-3 text-center text-xs font-semibold text-[#7367f0] dark:bg-[#302f4b]">
          Alcanzaste el máximo de 2 correos. Desconecta uno para agregar otro.
        </p>
      )}
    </article>
  );
}
