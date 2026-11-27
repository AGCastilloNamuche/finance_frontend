import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import TablerIcon from "../components/TablerIcon";
import { useToast } from "../components/Toast/useToast";
import { getApiErrorMessage } from "../utils/api";
import {
  getAccounts,
  getCategories,
  type Account,
  type Category,
} from "../utils/financeApi";
import {
  confirmCandidate,
  discardCandidate,
  getCandidates,
  type FinancialEventCandidate,
} from "../utils/integrationApi";

type ReviewFilter = "all" | "incoming" | "outgoing" | "credit";

const kindLabels: Record<FinancialEventCandidate["kind"], string> = {
  deposit: "Depósito",
  payment: "Pago o consumo",
  transfer: "Transferencia",
  credit: "Crédito",
};

const dateHeadingFormatter = new Intl.DateTimeFormat("es-PE", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

const timeFormatter = new Intl.DateTimeFormat("es-PE", {
  hour: "numeric",
  minute: "2-digit",
});

const money = (value: string | number, currency = "PEN") => {
  const amount = Number(value) || 0;
  try {
    return new Intl.NumberFormat("es-PE", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
};

const dateKey = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Sin fecha bancaria"
    : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

const dateHeading = (value: string) => {
  if (value === "Sin fecha bancaria") return value;
  const [year, month, day] = value.split("-").map(Number);
  const formatted = dateHeadingFormatter.format(
    new Date(year, month - 1, day, 12),
  );
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
};

const candidateTitle = (candidate: FinancialEventCandidate) =>
  candidate.description ||
  candidate.counterparty ||
  `${kindLabels[candidate.kind]} detectado`;

export default function MovementReviewList() {
  const navigate = useNavigate();
  const { show } = useToast();
  const [candidates, setCandidates] = useState<FinancialEventCandidate[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<ReviewFilter>("all");
  const [busyCandidate, setBusyCandidate] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
        getCandidates(),
        getAccounts(),
        getCategories(),
      ])
      .then(([candidateData, accountData, categoryData]) => {
        if (!active) return;
      setCandidates(
        candidateData.filter(
          (candidate) =>
            candidate.status === "pending" ||
            candidate.status === "needs_review",
        ),
      );
      setAccounts(accountData);
      setCategories(categoryData);
      })
      .catch((requestError) => {
        if (!active) return;
        setError(
          getApiErrorMessage(
            requestError,
            "No pudimos cargar los movimientos pendientes.",
          ),
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const accountNames = useMemo(
    () => new Map(accounts.map((account) => [account.id, account.name])),
    [accounts],
  );
  const categoryNames = useMemo(
    () => new Map(categories.map((category) => [category.id, category.name])),
    [categories],
  );

  const visibleCandidates = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase("es");
    return [...candidates]
      .filter((candidate) => {
        if (filter === "incoming" && candidate.direction !== "incoming") {
          return false;
        }
        if (filter === "outgoing" && candidate.direction !== "outgoing") {
          return false;
        }
        if (filter === "credit" && candidate.kind !== "credit") {
          return false;
        }
        if (!normalizedSearch) return true;
        return [
          candidateTitle(candidate),
          candidate.counterparty,
          candidate.institution_name,
          candidate.account_hint,
          candidate.suggested_category_name,
        ].some((value) =>
          String(value || "")
            .toLocaleLowerCase("es")
            .includes(normalizedSearch),
        );
      })
      .sort(
        (left, right) =>
          new Date(right.occurred_at).getTime() -
          new Date(left.occurred_at).getTime(),
      );
  }, [candidates, filter, search]);

  const groupedCandidates = useMemo(() => {
    const groups = new Map<string, FinancialEventCandidate[]>();
    visibleCandidates.forEach((candidate) => {
      const key = dateKey(candidate.occurred_at);
      groups.set(key, [...(groups.get(key) || []), candidate]);
    });
    return [...groups.entries()];
  }, [visibleCandidates]);

  const removeCandidate = (candidateId: string) => {
    setCandidates((current) =>
      current.filter((candidate) => candidate.id !== candidateId),
    );
  };

  const openDetail = (candidateId: string) => {
    navigate(`/movement-review/${candidateId}?from=list`);
  };

  const register = async (candidate: FinancialEventCandidate) => {
    const accountId =
      candidate.suggested_source_account || candidate.account || "";
    const categoryId = candidate.suggested_category || candidate.category || "";
    const requiresDetail =
      candidate.kind === "credit" ||
      candidate.is_credit_card_payment ||
      Boolean(candidate.is_internal_transfer) ||
      candidate.ownership_status === "uncertain" ||
      !accountId ||
      !categoryId;

    if (requiresDetail) {
      openDetail(candidate.id);
      return;
    }

    setBusyCandidate(candidate.id);
    setError("");
    try {
      await confirmCandidate(candidate.id, {
        account: accountId,
        category: categoryId,
        description: candidateTitle(candidate),
        remember_mapping: Boolean(candidate.account_hint),
        reference_kind: candidate.reference_kind,
      });
      removeCandidate(candidate.id);
      show({
        title: "Movimiento registrado",
        message: `Se guardó en ${accountNames.get(accountId) || "la cuenta sugerida"} sin crear duplicados.`,
        type: "success",
      });
    } catch (requestError) {
      setError(
        getApiErrorMessage(
          requestError,
          "No pudimos registrar este movimiento.",
        ),
      );
    } finally {
      setBusyCandidate("");
    }
  };

  const discard = async (candidate: FinancialEventCandidate) => {
    setBusyCandidate(candidate.id);
    setError("");
    try {
      await discardCandidate(candidate.id);
      removeCandidate(candidate.id);
      show({
        title: "Movimiento descartado",
        message: "No modificamos ningún saldo.",
        type: "success",
      });
    } catch (requestError) {
      setError(
        getApiErrorMessage(
          requestError,
          "No pudimos descartar este movimiento.",
        ),
      );
    } finally {
      setBusyCandidate("");
    }
  };

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-4 text-slate-950 dark:text-slate-100">
      <Link
        className="inline-flex w-fit items-center gap-2 rounded-full px-1 py-1 text-sm font-semibold text-[#08a88a] hover:text-[#067c68]"
        to="/settings"
      >
        <TablerIcon name="chevron-left" size={18} />
        Volver a Integraciones
      </Link>

      <section className="overflow-hidden rounded-[28px] ]">
        <header className="grid gap-4  px-5 py-5 sm:px-7 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
          <div>
            <h1 className="mt-1 text-3xl font-[400]! tracking-tight sm:text-4xl!">
              Movimientos por revisar
            </h1>
            <p className="mt-1 text-sm font-[300]!">
              Comprueba los datos extraídos antes de modificar tus saldos.
            </p>
          </div>

          <div className="flex min-w-[240px] items-center justify-between gap-5 rounded-2xl px-5 py-4">
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-white dark:bg-[#1e1e21] text-redito-600 shadow-sm">
                <TablerIcon
                  stroke={1.2}
                  name="checkup-list"
                  data-lucide="clipboard-list"
                  className="h-5 w-5"
                />
              </span>

              <div>
                <p className="text-xs font-[300]">Pendientes</p>
                <p className="text-lg! font-[400] text-navy-900">
                  {candidates.length} movimientos
                </p>
              </div>
            </div>
          </div>
        </header>

        <div className="grid gap-3  px-5 py-4  sm:px-7 lg:grid-cols-[minmax(240px,1fr)_auto] lg:items-center">
          <label className="relative block">
            <span className="sr-only">Buscar movimientos</span>
            <TablerIcon
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400!"
              name="search"
              size={10}
              stroke={1}
            />
            <input
              className="h-11 w-full shadow-sm rounded-xl border border-slate-200 bg-transparent! pl-10 pr-3 text-sm outline-none transition focus:border-[#08a88a] focus:ring-4 focus:ring-[#08a88a]/10 dark:border-white/10  dark:text-white"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar banco, referencia o detalle..."
              type="search"
              value={search}
            />
          </label>
          <div
            className="flex flex-wrap gap-2"
            aria-label="Filtrar movimientos"
          >
            {(
              [
                ["all", "Todos"],
                ["incoming", "Ingresos"],
                ["outgoing", "Egresos"],
                ["credit", "Créditos"],
              ] as Array<[ReviewFilter, string]>
            ).map(([value, label]) => (
              <button
                className={`h-9 rounded-full border px-4 text-xs font-bold transition cursor-pointer ${
                  filter === value
                    ? "bg-[#e2f5e8] text-[#28c76f] dark:bg-[#334a4f] "
                    : "border-slate-200 bg-transparent! text-slate-600 hover:border-[#08a88a]/50 dark:border-white/10  dark:text-slate-300"
                }`}
                key={value}
                onClick={() => setFilter(value)}
                type="button"
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div
            className="mx-5 mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200 sm:mx-7"
            role="alert"
          >
            {error}
          </div>
        )}

        {loading ? (
          <div className="px-7 py-16 text-center text-sm text-slate-500">
            Cargando movimientos pendientes...
          </div>
        ) : groupedCandidates.length === 0 ? (
          <div className="grid place-items-center gap-3 px-7 py-16 text-center">
            <span className="grid h-14 w-14 place-items-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-300">
              <TablerIcon name="receipt-2" size={27} />
            </span>
            <div>
              <h2 className="text-lg font-bold">
                No hay movimientos por revisar
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Cuando Rédito detecte un caso ambiguo aparecerá aquí.
              </p>
            </div>
            {search || filter !== "all" ? (
              <button
                className="text-sm font-bold text-[#08a88a] cursor-pointer"
                onClick={() => {
                  setSearch("");
                  setFilter("all");
                }}
                type="button"
              >
                Limpiar filtros
              </button>
            ) : null}
          </div>
        ) : (
          <div>
            {groupedCandidates.map(([group, items]) => (
              <section key={group}>
                <div className="flex items-center gap-2 px-5 pt-2.5">
                  <span className="grid h-9 text-[#02204e]! place-items-center rounded-xl  text-navy-800">
                    <TablerIcon  stroke={1} name="calendar-smile" />
                  </span>

                  <h2 className="text-xs! font-[400]! uppercase tracking-[0.16em] text-navy-900 ">
                  {dateHeading(group)}
                  </h2>
                </div>

                <ul className="divide-[#e5e7eb] dark:divide-[#3b3b42] divide-y rounded-3xl  bg-white  border border-gray-100  dark:border-[#3b3b42] dark:bg-[#29292e]">
                  {items.map((candidate) => {
                    const isIncoming = candidate.direction === "incoming";
                    const confidence = Math.round(
                      (Number(candidate.confidence) || 0) * 100,
                    );
                    const accountId =
                      candidate.suggested_source_account ||
                      candidate.account ||
                      "";
                    const categoryId =
                      candidate.suggested_category || candidate.category || "";
                    const accountName =
                      accountNames.get(accountId) ||
                      candidate.account_name ||
                      "Cuenta por confirmar";
                    const categoryName =
                      categoryNames.get(categoryId) ||
                      candidate.suggested_category_name ||
                      candidate.category_name ||
                      "Categoría por confirmar";
                    const isBusy = busyCandidate === candidate.id;

                    return (
                      <li
                        className="grid gap-3 rounded-3xl px-5 py-4 transition hover:bg-slate-50/80 dark:hover:bg-white/[.025] sm:px-7 xl:grid-cols-[auto_minmax(0,1fr)_auto] xl:items-center"
                        key={candidate.id}
                      >
                        <span
                          className={`grid h-11 w-11 place-items-center rounded-2xl ${
                            isIncoming
                              ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-300"
                              : "bg-rose-50 text-rose-500 dark:bg-rose-950/35 dark:text-rose-300"
                          }`}
                        >
                          <TablerIcon
                            name={
                              isIncoming ? "arrow-down-left" : "arrow-up-right"
                            }
                            size={21}
                            stroke={2.2}
                          />
                        </span>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="truncate text-sm font-bold sm:text-[15px]">
                              {candidateTitle(candidate)}
                            </h3>
                            <span
                              className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold ${
                                isIncoming
                                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                                  : "bg-rose-50 text-rose-600 dark:bg-rose-950/35 dark:text-rose-300"
                              }`}
                            >
                              {kindLabels[candidate.kind]} ·{" "}
                              {isIncoming ? "Ingreso" : "Salida"}
                            </span>
                            <span className="rounded-full bg-[#e8f8f5] px-2.5 py-1 text-[10px] font-extrabold text-[#078c75] dark:bg-[#123337] dark:text-[#4de1c7]">
                              {confidence}% confianza
                            </span>
                            {candidate.data_warnings?.length ? (
                              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-extrabold text-amber-700 dark:bg-amber-400/10 dark:text-amber-300">
                                Verificar categoría
                              </span>
                            ) : null}
                            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-600 dark:bg-white/10 dark:text-slate-300">
                              {candidate.parse_source === "ai" ? "Interpretado por IA" : "Interpretado por reglas"}
                            </span>
                          </div>
                          <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
                            {candidate.institution_name ||
                              "Banco por identificar"}
                            {" · "}
                            {candidate.account_hint
                              ? `•••• ${candidate.account_hint.slice(-4)}`
                              : "Sin referencia"}
                            {" · "}
                            {timeFormatter.format(
                              new Date(candidate.occurred_at),
                            )}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
                            <span>
                              <strong>Cuenta:</strong>{" "}
                              <span className="text-slate-500 dark:text-slate-400">
                                {accountName}
                              </span>
                            </span>
                            <span>
                              <strong>Categoría:</strong>{" "}
                              <span className="text-slate-500 dark:text-slate-400">
                                {categoryName}
                              </span>
                            </span>
                            {candidate.counterparty ? (
                              <span>
                                <strong>Contraparte:</strong>{" "}
                                <span className="text-slate-500 dark:text-slate-400">
                                  {candidate.counterparty}
                                </span>
                              </span>
                            ) : null}
                            {candidate.destination_institution_name ? (
                              <span>
                                <strong>Destino:</strong>{" "}
                                <span className="text-slate-500 dark:text-slate-400">
                                  {candidate.destination_institution_name}{candidate.destination_reference_hint ? ` · •${candidate.destination_reference_hint}` : ""}
                                </span>
                              </span>
                            ) : null}
                          </div>
                        </div>

                        <div className="grid gap-2 sm:grid-cols-[auto_auto_auto] sm:items-center xl:justify-end">
                          <strong
                            className={`text-right text-base ${
                              isIncoming ? "text-emerald-600" : "text-rose-500"
                            }`}
                          >
                            {isIncoming ? "+" : "−"}{" "}
                            {money(candidate.amount, candidate.currency)}
                          </strong>
                          <button
                            className="h-9 cursor-pointer rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-600 transition hover:border-slate-400 dark:border-white/10 dark:text-slate-300"
                            disabled={isBusy}
                            onClick={() => openDetail(candidate.id)}
                            type="button"
                          >
                            Ver detalle
                          </button>
                          <div className="flex gap-2">
                            <button
                              className="h-9 flex-1 cursor-pointer rounded-xl border border-red-200 px-3 text-xs font-bold text-red-600 transition hover:bg-red-50 disabled:opacity-50 dark:border-red-900/60 dark:text-red-300 dark:hover:bg-red-950/30"
                              disabled={isBusy}
                              onClick={() => void discard(candidate)}
                              type="button"
                            >
                              No, descartar
                            </button>
                            <button
                              className="h-9 flex-1 rounded-xl cursor-pointer bg-[#08a88a] px-3 text-xs font-bold text-white transition hover:bg-[#078c75] disabled:opacity-50"
                              disabled={isBusy}
                              onClick={() => void register(candidate)}
                              type="button"
                            >
                              {isBusy ? "Procesando..." : "Sí, registrar"}
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
