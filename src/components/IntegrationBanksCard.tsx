import {
  IconBuildingBank,
  IconCheck,
  IconChevronDown,
  IconDeviceFloppy,
  IconMailPlus,
  IconPlus,
  IconTrash,
} from "@tabler/icons-react";
import { type FormEvent, useMemo, useState } from "react";

import {
  type FinancialInstitution,
  type ManualBank,
} from "../utils/integrationApi";
import {
  getEmailFieldError,
  getRequiredFieldError,
} from "../utils/formValidation";
import AuthInput from "./AuthInput";
import BankLogo from "./BankLogo";

type IntegrationBanksCardProps = {
  banks: FinancialInstitution[];
  dirty: boolean;
  manualBanks: ManualBank[];
  onManualBanksChange: (banks: ManualBank[]) => void;
  onSave: () => void;
  onSelectedIdsChange: (ids: string[]) => void;
  saving: boolean;
  selectedIds: string[];
};

function normalizeSender(sender: string) {
  return sender.trim().toLowerCase();
}

export default function IntegrationBanksCard({
  banks,
  dirty,
  manualBanks,
  onManualBanksChange,
  onSave,
  onSelectedIdsChange,
  saving,
  selectedIds,
}: IntegrationBanksCardProps) {
  const [manualName, setManualName] = useState("");
  const [manualSender, setManualSender] = useState("");
  const [manualTouched, setManualTouched] = useState(false);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedBanks = useMemo(
    () => banks.filter((bank) => selectedSet.has(bank.id)),
    [banks, selectedSet],
  );
  const availableBanks = useMemo(
    () => banks.filter((bank) => !selectedSet.has(bank.id)),
    [banks, selectedSet],
  );
  const totalSelected = selectedIds.length + manualBanks.length;
  const manualNameError = getRequiredFieldError(manualName);
  const manualSenderError = getEmailFieldError(manualSender);
  const duplicatedSender = manualBanks.some(
    (bank) => normalizeSender(bank.sender) === normalizeSender(manualSender),
  );

  const toggleBank = (bankId: string) => {
    onSelectedIdsChange(
      selectedSet.has(bankId)
        ? selectedIds.filter((id) => id !== bankId)
        : [...selectedIds, bankId],
    );
  };

  const addManualBank = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setManualTouched(true);
    if (manualNameError || manualSenderError || duplicatedSender) return;

    onManualBanksChange([
      ...manualBanks,
      {
        name: manualName.trim(),
        sender: normalizeSender(manualSender),
      },
    ]);
    setManualName("");
    setManualSender("");
    setManualTouched(false);
  };

  const renderBank = (bank: FinancialInstitution, selected: boolean) => (
    <button
      aria-pressed={selected}
      className={[
        "group flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition",
        selected
          ? "border-[#00cfc1] bg-[#e8fbf8] shadow-[0_0_0_1px_rgba(0,207,193,.1)] dark:border-[#00cfc1]/70 dark:bg-[#173a3a]"
          : "border-slate-200 bg-white hover:border-[#00cfc1]/60 hover:bg-slate-50 dark:border-white/10 dark:bg-[#242429] dark:hover:bg-[#29292f]",
      ].join(" ")}
      key={bank.id}
      onClick={() => toggleBank(bank.id)}
      type="button"
    >
      <BankLogo
        code={bank.code}
        color={bank.brand_color}
        logoUrl={bank.logo_url}
        name={bank.name}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold! text-redito-navy">
          {bank.name}
        </span>
        <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400">
          {bank.parser_key
            ? "Automatización disponible"
            : "Revisión manual de movimientos"}
        </span>
      </span>
      <span
        aria-hidden="true"
        className={[
          "grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 transition",
          selected
            ? "border-[#00cfc1] bg-[#00cfc1] text-white"
            : "border-slate-300 text-transparent dark:border-white/20",
        ].join(" ")}
      >
        <IconCheck size={15} stroke={3} />
      </span>
    </button>
  );

  return (
    <article
      className="rounded-4xl bg-white  border border-gray-100  dark:border-[#3b3b42] dark:bg-[#29292e] p-5 shadow-card  sm:p-6"
      id="bancos"
    >
      <div className="mb-5 flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#e0f4f7] text-[#06bad1] shadow-sm dark:bg-[#31485f]">
            <IconBuildingBank size={23} />
          </div>
          <div className="min-w-0">
            <p className="text-[11px]! font-bold! uppercase tracking-wider text-[#00a99d]">
              Remitentes permitidos
            </p>
            <h2 className="text-xl font-[400]! text-redito-navy">Tus bancos</h2>
            <p className="text-sm font-[300]!">
              Elige qué instituciones puede procesar Rédito.
            </p>
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-[#e8fbf8] px-3 py-1.5 text-xs font-bold! text-[#008f86] dark:bg-[#173a3a] dark:text-[#66e4dc]">
          {totalSelected} {totalSelected === 1 ? "seleccionado" : "seleccionados"}
        </span>
      </div>

      <div className="space-y-4">
        <section aria-labelledby="selected-banks-title">
          <div className="mb-2 flex items-center justify-between">
            <h3
              className="text-xs font-bold! uppercase tracking-wide text-slate-500"
              id="selected-banks-title"
            >
              Seleccionados para tu agente
            </h3>
            <span className="text-[11px] text-slate-400">
              {selectedBanks.length} del sistema
            </span>
          </div>
          {selectedBanks.length ? (
            <div className="space-y-2">
              {selectedBanks.map((bank) => renderBank(bank, true))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-3 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
              Aún no seleccionaste un banco del catálogo.
            </div>
          )}
        </section>

        {availableBanks.length ? (
          <details className="group rounded-2xl border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-[#2f2f33]">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-bold! text-slate-600 dark:text-slate-300">
              <span>
                Bancos disponibles en Rédito
                <small className="ml-2 text-[11px] font-normal text-slate-400">
                  {availableBanks.length}
                </small>
              </span>
              <IconChevronDown
                className="transition group-open:rotate-180"
                size={17}
              />
            </summary>
            <div className="grid gap-2 border-t border-slate-200 p-3 dark:border-white/10 sm:grid-cols-2">
              {availableBanks.map((bank) => renderBank(bank, false))}
            </div>
          </details>
        ) : null}

        {manualBanks.length ? (
          <section aria-labelledby="manual-banks-title">
            <div className="mb-2 flex items-center justify-between">
              <h3
                className="text-xs font-bold! uppercase tracking-wide text-slate-500"
                id="manual-banks-title"
              >
                Agregados por ti
              </h3>
              <span className="text-[11px] text-slate-400">
                Siempre requieren revisión
              </span>
            </div>
            <div className="space-y-2">
              {manualBanks.map((bank) => (
                <div
                  className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-800/50 dark:bg-amber-950/20"
                  key={`${bank.name}-${bank.sender}`}
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                    <IconMailPlus size={18} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <strong className="block truncate text-sm text-redito-navy">
                      {bank.name}
                    </strong>
                    <small className="block truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {bank.sender}
                    </small>
                  </span>
                  <button
                    aria-label={`Eliminar ${bank.name}`}
                    className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-lg text-slate-400 transition hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/30"
                    onClick={() =>
                      onManualBanksChange(
                        manualBanks.filter(
                          (item) =>
                            !(
                              item.name === bank.name &&
                              item.sender === bank.sender
                            ),
                        ),
                      )
                    }
                    type="button"
                  >
                    <IconTrash size={16} />
                  </button>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        <form
          className="rounded-2xl bg-slate-50 p-4 dark:bg-[#2f2f33]"
          noValidate
          onSubmit={addManualBank}
        >
          <div className="mb-3 flex items-start gap-2">
            <IconMailPlus
              className="mt-0.5 shrink-0 text-slate-500"
              size={17}
            />
            <div>
              <h3 className="text-sm font-bold! text-redito-navy">
                Agregar banco manualmente
              </h3>
              <p className="mt-0.5 text-[11px]! leading-4 text-slate-500">
                Úsalo cuando tu banco no esté en el catálogo. Ingresa el nombre y
                el correo exacto que envía las alertas.
              </p>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-[1fr_1.2fr_auto] sm:items-start">
            <AuthInput
              compact
              error={manualTouched ? manualNameError : ""}
              icon="building-bank"
              id="manual-bank-name"
              label="Nombre del banco"
              name="manual_bank_name"
              onBlur={() => setManualTouched(true)}
              onChange={(event) => setManualName(event.target.value)}
              placeholder="Mi banco"
              value={manualName}
            />
            <AuthInput
              compact
              error={
                manualTouched
                  ? duplicatedSender
                    ? "Este remitente ya fue agregado."
                    : manualSenderError
                  : ""
              }
              id="manual-bank-sender"
              label="Correo remitente"
              name="manual_bank_sender"
              onBlur={() => setManualTouched(true)}
              onChange={(event) => setManualSender(event.target.value)}
              placeholder="avisos@mibanco.com"
              type="email"
              value={manualSender}
            />
            <button
              className="mt-[23px] inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#00b8ac] px-4 text-xs font-bold! text-white transition hover:bg-[#009e94] disabled:cursor-not-allowed disabled:opacity-50"
              disabled={saving}
              type="submit"
            >
              <IconPlus size={16} />
              Agregar
            </button>
          </div>
        </form>

        <div className="flex flex-col gap-2 border-t border-slate-100 pt-4 dark:border-white/10 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11px]! leading-4 text-slate-500">
            Solo se procesan correos de los bancos que guardes aquí.
          </p>
          <button
            className="inline-flex min-h-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#7367f0] px-4 text-xs font-bold! text-white transition hover:bg-[#6559dc] disabled:cursor-not-allowed disabled:opacity-50"
            disabled={saving || !dirty}
            onClick={onSave}
            type="button"
          >
            <IconDeviceFloppy size={16} />
            {saving ? "Guardando..." : "Guardar bancos"}
          </button>
        </div>
      </div>
    </article>
  );
}
