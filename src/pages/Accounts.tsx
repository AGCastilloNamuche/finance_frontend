import {
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { Link } from "react-router-dom";
import AuthInput from "../components/AuthInput";
import Autocomplete, {
  type AutocompleteOption,
} from "../components/Autocomplete";
import BankLogo from "../components/BankLogo";
import TablerIcon from "../components/TablerIcon";
import { useToast } from "../components/Toast/useToast";
import { getApiErrorMessage } from "../utils/api";
import {
  archiveAccount,
  createAccount,
  createTransaction,
  deleteTransaction,
  getAccountOverview,
  getAccountTypes,
  getCategories,
  getTransactions,
  unlinkExternalAccountMapping,
  updateAccount,
  updateTransaction,
  type Account,
  type AccountOverview,
  type AccountType,
  type Category,
  type WalletTransaction,
} from "../utils/financeApi";
import {
  getFinancialInstitutions,
  type FinancialInstitution,
} from "../utils/integrationApi";

const money = new Intl.NumberFormat("es-PE", {
  style: "currency",
  currency: "PEN",
  minimumFractionDigits: 2,
});
const shortMonth = new Intl.DateTimeFormat("es-PE", { month: "short" });
const longDate = new Intl.DateTimeFormat("es-PE", {
  weekday: "long",
  day: "2-digit",
  month: "long",
  year: "numeric",
});
const todayInputValue = () => new Date().toISOString().slice(0, 10);
const HISTORY_PAGE_SIZE = 6;
const numeric = (value: string | number | null | undefined) =>
  Number(value ?? 0) || 0;
const formatMoney = (value: string | number | null | undefined) =>
  money.format(numeric(value));
type HistoryQuickFilter = "all" | "income" | "expense" | "recent";
const movementSign = (movement: WalletTransaction) =>
  movement.flow_direction === "income" ||
  movement.flow_direction === "transfer_in"
    ? "+"
    : "-";

type CompactSelectorProps = {
  id: string;
  label?: string;
  options: AutocompleteOption[];
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
};

function CompactSelector({
  id,
  label,
  options,
  placeholder,
  value,
  onChange,
}: CompactSelectorProps) {
  return (
    <div className="compact-autocomplete relative min-w-0 focus-within:z-[200] [&_.autocomplete-container]:!gap-1.5 [&_.autocomplete-label]:!text-xs [&_.autocomplete-input]:!h-11 [&_.autocomplete-input]:!min-h-11 [&_.autocomplete-input]:!rounded-xl [&_.autocomplete-input]:!border-slate-200 [&_.autocomplete-input]:!px-3 [&_.autocomplete-input]:!pr-10 [&_.autocomplete-input]:!text-sm [&_.autocomplete-dropdown]:!max-h-28 [&_.autocomplete-dropdown]:!gap-0.5 [&_.autocomplete-dropdown]:!rounded-xl [&_.autocomplete-dropdown]:!p-1 [&_.autocomplete-item]:!min-h-8 [&_.autocomplete-item]:!rounded-lg [&_.autocomplete-item]:!px-3 [&_.autocomplete-item]:!py-1.5 dark:[&_.autocomplete-input]:!border-white/10">
      <Autocomplete
        id={id}
        label={label}
        options={options}
        placeholder={placeholder}
        value={value}
        onChange={(nextValue) => onChange(String(nextValue))}
      />
    </div>
  );
}

const emptyAccountForm = {
  name: "",
  description: "",
  account_type: "",
  institution_name: "",
  currency: "PEN",
  masked_reference: "",
  credit_limit: "",
  opening_balance: "",
};

type AccountCardStackProps = {
  accounts: Account[];
  selectedId: string;
  onSelect: (accountId: string) => void;
  onEdit: (account: Account) => void;
};

const accountCardBackgrounds = [
  "from-[#071b49] via-[#17377f] to-[#3348d4]",
  "from-[#341151] via-[#69328f] to-[#a45bd5]",
  "from-[#0c5160] via-[#087c83] to-[#0db89b]",
  "from-[#521c20] via-[#92343b] to-[#dc645d]",
];

function AccountCardStack({
  accounts,
  selectedId,
  onSelect,
  onEdit,
}: AccountCardStackProps) {
  const [dragStart, setDragStart] = useState<number | null>(null);
  const [dragOffset, setDragOffset] = useState(0);
  const selectedIndex = Math.max(
    0,
    accounts.findIndex((account) => account.id === selectedId),
  );
  const selected = accounts[selectedIndex] ?? accounts[0];
  const previews =
    accounts.length > 1
      ? Array.from(
          { length: Math.min(2, accounts.length - 1) },
          (_, offset) =>
            accounts[(selectedIndex + offset + 1) % accounts.length],
        )
      : [];

  const selectRelative = (offset: number) => {
    if (!accounts.length) return;
    const index = (selectedIndex + offset + accounts.length) % accounts.length;
    onSelect(accounts[index].id);
  };

  const finishDrag = (event: PointerEvent<HTMLElement>) => {
    if (dragStart === null) return;
    const distance = event.clientY - dragStart;
    if (Math.abs(distance) >= 42) {
      selectRelative(distance < 0 ? 1 : -1);
    }
    setDragStart(null);
    setDragOffset(0);
  };

  const handleKeyboard = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowRight") {
      event.preventDefault();
      selectRelative(1);
    } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
      event.preventDefault();
      selectRelative(-1);
    }
  };

  if (!selected) return null;

  const activeTop = previews.length * 30;
  const selectedPalette =
    accountCardBackgrounds[selectedIndex % accountCardBackgrounds.length];
  const selectedIsCreditCard = selected.account_type_name
    .toLowerCase()
    .includes("tarjeta de crédito");
  const cardSummary = selected.credit_card_summary;
  const debtUsed = selectedIsCreditCard
    ? cardSummary
      ? numeric(cardSummary.total_debt)
      : Math.max(0, -numeric(selected.balance))
    : 0;
  const creditLimit = selectedIsCreditCard ? numeric(selected.credit_limit) : 0;
  const availableCredit =
    selectedIsCreditCard && creditLimit > 0
      ? Math.max(0, creditLimit - debtUsed)
      : null;

  return (
    <div>
      <div
        className="relative h-[238px] select-none"
        aria-label="Tarjetas de cuentas"
      >
        {[...previews].reverse().map((account, reverseIndex) => {
          const visualIndex = previews.length - reverseIndex - 1;
          const accountIndex = accounts.findIndex(
            (item) => item.id === account.id,
          );
          const palette =
            accountCardBackgrounds[
              Math.max(0, accountIndex) % accountCardBackgrounds.length
            ];
          return (
            <button
              key={account.id}
              type="button"
              className={`absolute inset-x-2 h-20 rounded-[18px] bg-linear-to-r ${palette} px-5 pt-2.5 text-left text-white shadow-lg transition hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400`}
              style={{ top: visualIndex * 30, zIndex: visualIndex + 1 }}
              onClick={() => onSelect(account.id)}
              aria-label={`Ver saldo de ${account.name}`}
            >
              <span className="flex items-center justify-between gap-3 text-xs font-extrabold">
                <span className="truncate">{account.name}</span>
                <span>{formatMoney(account.balance)}</span>
              </span>
            </button>
          );
        })}

        <article
          className={`absolute inset-x-0 grid min-h-44 cursor-grab touch-none content-between overflow-hidden rounded-[18px] bg-linear-to-br ${selectedPalette} p-4 text-white shadow-[0_18px_34px_rgba(20,45,111,.24)] transition-[transform,top] duration-200 active:cursor-grabbing`}
          style={{
            top: activeTop,
            zIndex: previews.length + 2,
            transform: `translateY(${Math.max(-72, Math.min(72, dragOffset))}px) rotate(${dragOffset / 32}deg)`,
          }}
          tabIndex={0}
          role="group"
          aria-label={`${selected.name}, saldo ${formatMoney(selected.balance)}`}
          onKeyDown={handleKeyboard}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            setDragStart(event.clientY);
          }}
          onPointerMove={(event) => {
            if (dragStart !== null) setDragOffset(event.clientY - dragStart);
          }}
          onPointerUp={finishDrag}
          onPointerCancel={() => {
            setDragStart(null);
            setDragOffset(0);
          }}
        >
          <div className="relative z-1 flex items-center gap-2.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/14">
              <TablerIcon
                name={selectedIsCreditCard ? "credit-card" : "building-bank"}
              />
            </span>
            <div className="grid min-w-0 flex-1">
              <strong className="truncate text-sm">{selected.name}</strong>
              <small className="truncate text-[9px] text-white/70">
                {selected.display_institution || "Por vincular"} ·{" "}
                {selected.account_type_name}
              </small>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                className="grid size-7 place-items-center rounded-full border border-white/15 bg-white/10 transition hover:bg-white/20"
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.stopPropagation();
                  onEdit(selected);
                }}
                aria-label={`Editar ${selected.name}`}
              >
                <TablerIcon name="pencil" size={14} />
              </button>
              <span className="rounded-full border border-white/15 bg-white/10 px-2 py-1 text-[9px] font-bold">
                {selectedIndex + 1}/{accounts.length}
              </span>
            </div>
          </div>
          <div className="relative z-1 flex items-end justify-between gap-3">
            <div className="grid gap-1">
              <small className="text-[9px] text-white/65">
                {selected.is_provisional
                  ? "Referencia Rédito provisional"
                  : "Últimos 4 dígitos"}
              </small>
              <b className="tracking-[.22em]">{selected.display_reference}</b>
            </div>
            <div className="grid text-right">
              <small className="text-[9px] text-white/65">
                {selectedIsCreditCard ? "Deuda utilizada" : "Saldo disponible"}
              </small>
              <strong className="text-2xl">
                {formatMoney(
                  selectedIsCreditCard ? debtUsed : selected.balance,
                )}
              </strong>
              {availableCredit !== null ? (
                <small className="mt-0.5 text-[9px] text-white/70">
                  Disponible: {formatMoney(availableCredit)} de{" "}
                  {formatMoney(creditLimit)}
                </small>
              ) : null}
              {cardSummary ? (
                <small className="mt-0.5 text-[9px] text-white/70">
                  Facturada {formatMoney(cardSummary.billed_pending)} · No facturada{" "}
                  {formatMoney(cardSummary.unbilled_debt)}
                </small>
              ) : null}
            </div>
          </div>
          <div className="relative z-1 flex items-center justify-between gap-3 text-[9px] text-white/65">
            <span>
              {cardSummary?.due_date
                ? `Próximo vencimiento ${longDate.format(new Date(`${cardSummary.due_date}T00:00:00`))}`
                : selected.is_provisional
                ? "Representación visual · no permite pagos"
                : "Desliza la tarjeta para cambiar de cuenta"}
            </span>
            <TablerIcon name="arrows-exchange" size={15} />
          </div>
          <span className="pointer-events-none absolute -bottom-28 -right-16 size-52 rounded-full border border-white/12" />
        </article>
      </div>
      {accounts.length > 1 ? (
        <div className="mt-1 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => selectRelative(-1)}
            className="grid size-8 place-items-center rounded-full border border-slate-200 bg-white text-slate-600 transition hover:border-teal-400 hover:text-teal-600 dark:border-white/10 dark:bg-slate-900 dark:text-slate-300"
            aria-label="Cuenta anterior"
          >
            <TablerIcon name="chevron-left" size={16} />
          </button>
          <div className="flex gap-1.5" aria-hidden="true">
            {accounts.map((account) => (
              <span
                key={account.id}
                className={`h-1.5 rounded-full transition-all ${
                  account.id === selected.id
                    ? "w-5 bg-teal-500"
                    : "w-1.5 bg-slate-300 dark:bg-slate-700"
                }`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => selectRelative(1)}
            className="grid size-8 place-items-center rounded-full border border-slate-200 bg-white text-slate-600 transition hover:border-teal-400 hover:text-teal-600 dark:border-white/10 dark:bg-slate-900 dark:text-slate-300"
            aria-label="Cuenta siguiente"
          >
            <TablerIcon name="chevron-right" size={16} />
          </button>
        </div>
      ) : null}
    </div>
  );
}

function Accounts() {
  const [overview, setOverview] = useState<AccountOverview | null>(null);
  const [transactionHistory, setTransactionHistory] = useState<
    WalletTransaction[]
  >([]);
  const [accountTypes, setAccountTypes] = useState<AccountType[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [institutions, setInstitutions] = useState<FinancialInstitution[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState("");
  const [loading, setLoading] = useState(true);
  const [accountForm, setAccountForm] = useState(emptyAccountForm);
  const [showAccountForm, setShowAccountForm] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [editForm, setEditForm] = useState(emptyAccountForm);
  const [movementForm, setMovementForm] = useState({
    account: "",
    category: "",
    amount: "",
    date: todayInputValue(),
    description: "",
    target_account: "",
  });
  const [editingMovement, setEditingMovement] =
    useState<WalletTransaction | null>(null);
  const [deletingMovement, setDeletingMovement] =
    useState<WalletTransaction | null>(null);
  const [movementEditForm, setMovementEditForm] = useState({
    account: "",
    category: "",
    amount: "",
    date: todayInputValue(),
    description: "",
  });
  const [filters, setFilters] = useState({
    quick: "all" as HistoryQuickFilter,
    search: "",
    account: "",
    category: "",
    period: "",
  });
  const [historyPage, setHistoryPage] = useState(1);
  const { show } = useToast();

  const accounts = useMemo(
    () => overview?.accounts ?? [],
    [overview?.accounts],
  );
  const transactions = transactionHistory;
  const selectedAccount =
    accounts.find((account) => account.id === selectedAccountId) ?? accounts[0];
  const selectedCategory = categories.find(
    (category) => category.id === movementForm.category,
  );
  const isTransfer =
    selectedCategory?.type_name.toLowerCase().includes("transfer") ?? false;
  const selectedNewAccountType = accountTypes.find(
    (type) => type.id === accountForm.account_type,
  );
  const isCreditCard =
    selectedNewAccountType?.name.toLowerCase().includes("tarjeta de crédito") ??
    false;
  const referenceRequired =
    Boolean(accountForm.institution_name) || isCreditCard;
  const referenceIsValid = /^\d{4}$/.test(accountForm.masked_reference);
  const referenceError =
    accountForm.masked_reference && !referenceIsValid
      ? "Ingresa exactamente los últimos 4 dígitos."
      : "";
  const accountFormIsValid = Boolean(
    accountForm.name.trim() &&
    accountForm.account_type &&
    (!referenceRequired || referenceIsValid) &&
    (!isCreditCard || accountForm.institution_name) &&
    (!isCreditCard ||
      !accountForm.credit_limit ||
      numeric(accountForm.credit_limit) > 0),
  );
  const selectedEditAccountType = accountTypes.find(
    (type) => type.id === editForm.account_type,
  );
  const editIsCreditCard =
    selectedEditAccountType?.name
      .toLowerCase()
      .includes("tarjeta de crédito") ?? false;
  const editReferenceRequired =
    Boolean(editForm.institution_name) || editIsCreditCard;
  const editReferenceIsValid = /^\d{4}$/.test(editForm.masked_reference);
  const editReferenceError =
    editForm.masked_reference && !editReferenceIsValid
      ? "Ingresa exactamente los últimos 4 dígitos."
      : "";
  const editFormIsValid = Boolean(
    editForm.name.trim() &&
    editForm.account_type &&
    (!editReferenceRequired || editReferenceIsValid) &&
    (!editIsCreditCard || editForm.institution_name) &&
    (!editIsCreditCard ||
      !editForm.credit_limit ||
      numeric(editForm.credit_limit) > 0),
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [
        nextOverview,
        nextTypes,
        nextCategories,
        nextInstitutions,
        nextTransactions,
      ] = await Promise.all([
        getAccountOverview(),
        getAccountTypes(),
        getCategories(),
        getFinancialInstitutions("PE"),
        getTransactions(),
      ]);
      setOverview(nextOverview);
      setTransactionHistory(nextTransactions);
      setAccountTypes(nextTypes);
      setCategories(nextCategories);
      setInstitutions(nextInstitutions);
      const preferred =
        nextOverview.accounts.find(
          (account) => account.id === selectedAccountId,
        ) ?? nextOverview.accounts[0];
      setSelectedAccountId(preferred?.id ?? "");
      setAccountForm((current) => ({
        ...current,
        account_type: current.account_type,
      }));
      setMovementForm((current) => ({
        ...current,
        account: current.account || preferred?.id || "",
        category: current.category || nextCategories[0]?.id || "",
      }));
    } catch (error) {
      show({
        title: "No se pudo cargar Cuentas",
        message: getApiErrorMessage(error),
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  }, [selectedAccountId, show]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadData(), 0);
    return () => window.clearTimeout(timer);
    // El cambio de selección no debe volver a solicitar todo el overview.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const institutionByName = useMemo(
    () =>
      new Map(
        institutions.map((institution) => [
          institution.name.toLowerCase(),
          institution,
        ]),
      ),
    [institutions],
  );

  const accountGroups = useMemo(() => {
    const groups = new Map<string, Account[]>();
    for (const account of accounts) {
      const key =
        account.display_institution ||
        account.institution_name ||
        "Por vincular";
      groups.set(key, [...(groups.get(key) ?? []), account]);
    }
    return [...groups.entries()];
  }, [accounts]);

  const filteredTransactions = useMemo(
    () =>
      transactions.filter((movement) => {
        if (filters.quick === "income" && movementSign(movement) !== "+")
          return false;
        if (filters.quick === "expense" && movementSign(movement) !== "-")
          return false;
        if (filters.quick === "recent") {
          const movementDate = new Date(`${movement.date}T00:00:00`);
          const sevenDaysAgo = new Date();
          sevenDaysAgo.setHours(0, 0, 0, 0);
          sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
          if (movementDate < sevenDaysAgo) return false;
        }
        const searchValue = filters.search.trim().toLowerCase();
        if (
          searchValue &&
          ![
            movement.account_name,
            movement.category_name,
            movement.description ?? "",
            movement.amount,
          ]
            .join(" ")
            .toLowerCase()
            .includes(searchValue)
        )
          return false;
        if (filters.account && movement.account !== filters.account)
          return false;
        if (filters.category && movement.category !== filters.category)
          return false;
        if (filters.period && !movement.date.startsWith(filters.period))
          return false;
        return true;
      }),
    [filters, transactions],
  );

  const historyPageCount = Math.max(
    1,
    Math.ceil(filteredTransactions.length / HISTORY_PAGE_SIZE),
  );
  const visibleHistoryPage = Math.min(historyPage, historyPageCount);
  const paginatedTransactions = useMemo(
    () =>
      filteredTransactions.slice(
        (visibleHistoryPage - 1) * HISTORY_PAGE_SIZE,
        visibleHistoryPage * HISTORY_PAGE_SIZE,
      ),
    [filteredTransactions, visibleHistoryPage],
  );
  const groupedTransactions = useMemo(() => {
    const groups = new Map<string, WalletTransaction[]>();
    for (const movement of paginatedTransactions) {
      groups.set(movement.date, [
        ...(groups.get(movement.date) ?? []),
        movement,
      ]);
    }
    return [...groups.entries()];
  }, [paginatedTransactions]);

  const changeHistoryFilter = (key: keyof typeof filters, value: string) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setHistoryPage(1);
  };

  const maxFlow = useMemo(
    () =>
      Math.max(
        1,
        ...(overview?.flow_history.flatMap((point) => [
          numeric(point.income),
          numeric(point.outflow),
        ]) ?? [1]),
      ),
    [overview],
  );

  const createNewAccount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!accountFormIsValid) return;
    try {
      await createAccount({
        ...accountForm,
        name: accountForm.name.trim(),
        description: accountForm.description.trim(),
        institution_name: accountForm.institution_name.trim(),
        masked_reference: accountForm.masked_reference.trim(),
        credit_limit:
          isCreditCard && accountForm.credit_limit
            ? accountForm.credit_limit
            : null,
      });
      setAccountForm({
        ...emptyAccountForm,
        account_type: "",
      });
      show({
        title: "Cuenta creada",
        message: "El saldo inicial quedó registrado sin contarlo como ingreso del mes.",
        type: "success",
      });
      setShowAccountForm(false);
      await loadData();
    } catch (error) {
      show({
        title: "No se pudo crear",
        message: getApiErrorMessage(error),
        type: "error",
      });
    }
  };

  const registerMovement = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (
      !movementForm.account ||
      !movementForm.category ||
      numeric(movementForm.amount) <= 0
    )
      return;
    try {
      await createTransaction({
        account: movementForm.account,
        category: movementForm.category,
        amount: movementForm.amount,
        date: movementForm.date,
        description: movementForm.description.trim(),
        target_account: isTransfer ? movementForm.target_account : null,
      });
      setMovementForm((current) => ({
        ...current,
        amount: "",
        description: "",
        target_account: "",
      }));
      show({
        title: "Movimiento guardado",
        message: "El libro financiero ya fue actualizado.",
        type: "success",
      });
      await loadData();
    } catch (error) {
      show({
        title: "No se pudo registrar",
        message: getApiErrorMessage(error),
        type: "error",
      });
    }
  };

  const openMovementEditor = (movement: WalletTransaction) => {
    setEditingMovement(movement);
    setMovementEditForm({
      account: movement.account,
      category: movement.category,
      amount: String(movement.amount),
      date: movement.date,
      description: movement.description ?? "",
    });
  };

  const saveEditedMovement = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (
      !editingMovement ||
      !movementEditForm.account ||
      !movementEditForm.category ||
      numeric(movementEditForm.amount) <= 0
    )
      return;
    try {
      await updateTransaction(editingMovement.id, {
        account: movementEditForm.account,
        category: movementEditForm.category,
        amount: movementEditForm.amount,
        date: movementEditForm.date,
        description: movementEditForm.description.trim(),
      });
      setEditingMovement(null);
      show({
        title: "Movimiento actualizado",
        message: "El saldo y la conciliación se recalcularon correctamente.",
        type: "success",
      });
      await loadData();
    } catch (error) {
      show({
        title: "No se pudo editar",
        message: getApiErrorMessage(error),
        type: "error",
      });
    }
  };

  const confirmDeleteMovement = async () => {
    if (!deletingMovement) return;
    try {
      await deleteTransaction(deletingMovement.id);
      setDeletingMovement(null);
      show({
        title: "Movimiento eliminado",
        message:
          "El saldo de la cuenta fue recalculado sin perder el historial de auditoría.",
        type: "success",
      });
      await loadData();
    } catch (error) {
      show({
        title: "No se pudo eliminar",
        message: getApiErrorMessage(error),
        type: "error",
      });
    }
  };

  const handleArchive = async (account: Account) => {
    try {
      await archiveAccount(account.id);
      show({
        title: "Cuenta archivada",
        message: "No se eliminó ningún dato histórico.",
        type: "success",
      });
      await loadData();
    } catch (error) {
      show({
        title: "No se puede archivar",
        message: getApiErrorMessage(error),
        type: "error",
      });
    }
  };

  const handleUnlink = async (mappingId: string) => {
    try {
      await unlinkExternalAccountMapping(mappingId);
      show({
        title: "Referencia desvinculada",
        message: "Los movimientos conservaron su cuenta.",
        type: "success",
      });
      await loadData();
    } catch (error) {
      show({
        title: "No se pudo desvincular",
        message: getApiErrorMessage(error),
        type: "error",
      });
    }
  };

  const openAccountEditor = (account: Account) => {
    setEditingAccount(account);
    setEditForm({
      name: account.name,
      description: account.description ?? "",
      account_type: account.account_type,
      institution_name: account.institution_name ?? "",
      currency: account.currency || "PEN",
      masked_reference: account.masked_reference ?? "",
      credit_limit:
        account.credit_limit === null ? "" : String(account.credit_limit),
      opening_balance: "",
    });
  };

  const saveEditedAccount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingAccount || !editFormIsValid) return;
    try {
      await updateAccount(editingAccount.id, {
        name: editForm.name.trim(),
        description: editForm.description.trim(),
        account_type: editForm.account_type,
        institution_name: editForm.institution_name.trim(),
        currency: editForm.currency,
        masked_reference: editForm.masked_reference.trim(),
        credit_limit:
          editIsCreditCard && editForm.credit_limit
            ? editForm.credit_limit
            : null,
      });
      show({
        title: "Tarjeta actualizada",
        message:
          "Rédito usará el banco y los últimos 4 dígitos para los próximos movimientos.",
        type: "success",
      });
      setEditingAccount(null);
      await loadData();
    } catch (error) {
      show({
        title: "No se pudo actualizar",
        message: getApiErrorMessage(error),
        type: "error",
      });
    }
  };

  const movementIsEditable = (movement: WalletTransaction) =>
    !movement.transfer_group &&
    (movement.source === "manual" || movement.source === "agent");

  const formatMovementDate = (value: string) => {
    const formatted = longDate.format(new Date(`${value}T12:00:00`));
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  };

  return (
    <div className="accounts-command-center grid gap-4 text-[var(--modern-text)]">
      <header className=" grid items-end gap-5 xl:grid-cols-[minmax(0,1fr)_auto]">
        <div>
          <h1 className="text-3xl font-[400]! tracking-tight text-redito-navy sm:text-4xl!">
            Cuentas y movimientos
          </h1>
          <p className="max-w-3xl text-sm! leading-6">
            Gestiona tus cuentas y revisa tu flujo financiero desde un solo
            lugar.
          </p>
          <button type="button" className="secondary-action mt-3" onClick={() => setShowAccountForm((value) => !value)}>
            <TablerIcon name={showAccountForm ? "x" : "plus"} size={17} /> {showAccountForm ? "Cerrar formulario" : "Agregar cuenta"}
          </button>
        </div>
        <div
          className="grid gap-2.5 sm:grid-cols-3"
          aria-label="Resumen mensual"
        >
          <article className="flex flex-col bg-white  border border-gray-100  dark:border-[#3b3b42] dark:bg-[#29292e] p-4 rounded-3xl">
            <span>Saldo disponible</span>
            <strong>{formatMoney(overview?.available_balance)}</strong>
          </article>
          <article className="positive flex flex-col bg-white  border border-gray-100  dark:border-[#3b3b42] dark:bg-[#29292e] p-4 rounded-3xl">
            <span>Entradas del mes</span>
            <strong>{formatMoney(overview?.month_cash_in)}</strong>
          </article>
          <article className="negative flex flex-col bg-white  border border-gray-100  dark:border-[#3b3b42] dark:bg-[#29292e] p-4 rounded-3xl">
            <span>Salidas del mes</span>
            <strong>{formatMoney(overview?.month_cash_out)}</strong>
          </article>
        </div>
      </header>

      {overview?.pending_candidates ? (
        <section className="accounts-identification-alert bg-[#ffefe2] text-[#ff9f42] dark:bg-[#51444a] grid items-center gap-3 rounded-xl  px-3 py-2.5 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
          <span>
            <TablerIcon name="alert-circle" size={20} />
          </span>
          <div>
            <strong>Tienes referencias o movimientos por identificar</strong>
            <small>
              Confirma la primera asociación para que Rédito reconozca las
              siguientes coincidencias.
            </small>
          </div>
          {overview.first_pending_candidate_id ? (
            <Link to="/movement-reviews">
              Revisar movimientos <TablerIcon name="chevron-right" size={16} />
            </Link>
          ) : null}
        </section>
      ) : overview?.provisional_accounts ? (
        <section className="accounts-identification-alert bg-white!  border border-gray-100!  dark:border-[#3b3b42]! dark:bg-[#29292e]! info grid items-center gap-3 rounded-xl  px-3 py-2.5 sm:grid-cols-[auto_minmax(0,1fr)]">
          <span>
            <TablerIcon name="building-bank" size={20} />
          </span>
          <div>
            <strong>Tu cuenta sueldo está lista para vincular</strong>
            <small>
              No hay movimientos pendientes. Cuando Rédito detecte la primera
              transferencia bancaria podrás asociar la cuenta real.
            </small>
          </div>
        </section>
      ) : null}

      {overview?.has_unconverted_currencies ? (
        <section className="accounts-identification-alert info grid items-center gap-3 rounded-xl border border-blue-100 bg-blue-50 px-3 py-2.5 text-blue-800 dark:border-blue-400/20 dark:bg-blue-400/10 dark:text-blue-200 sm:grid-cols-[auto_minmax(0,1fr)]">
          <span><TablerIcon name="alert-circle" size={20} /></span>
          <div><strong>Saldos separados por moneda</strong><small>No sumamos soles y dólares como si fueran equivalentes. El total principal muestra solo {overview.base_currency}.</small></div>
        </section>
      ) : null}

      <section className="accounts-primary-grid grid gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(340px,1fr)]">
        <article className="accounts-panel active-balances-panel overflow-hidden rounded-2xl bg-white!  border border-gray-100!  dark:border-[#3b3b42]! dark:bg-[#29292e]!">
          <header>
            <div>
              <span className="panel-icon">
                <TablerIcon name="wallet" />
              </span>
              <div>
                <h2>Saldos activos</h2>
                <p>Tus cuentas y saldos disponibles</p>
              </div>
            </div>
            {accounts.length > 1 ? (
              <small className="rounded-full bg-teal-50 px-2.5 py-1 text-[10px] font-extrabold text-teal-700 dark:bg-teal-400/10 dark:text-teal-300">
                Desliza para cambiar
              </small>
            ) : null}
          </header>
          {loading ? (
            <div className="accounts-empty">Cargando saldos…</div>
          ) : selectedAccount ? (
            <div className="active-account-layout">
              <div>
                <AccountCardStack
                  accounts={accounts}
                  selectedId={selectedAccount.id}
                  onSelect={setSelectedAccountId}
                  onEdit={openAccountEditor}
                />
                <button
                  className="add-account-dashed"
                  type="button"
                  onClick={() => {
                    setShowAccountForm(true);
                    window.setTimeout(() => document.getElementById("new-account-name")?.focus(), 0);
                  }}
                >
                  <TablerIcon name="plus" size={17} /> Agregar otra cuenta
                </button>
              </div>
              <div className="accounts-flow-card dark:bg-[#2f2f33]!">
                <div>
                  <strong>Resumen de saldos</strong>
                  <span>Últimos 6 meses</span>
                </div>
                <div className="flow-legend">
                  <span>
                    <i className="income" />
                    Ingresos reales
                  </span>
                  <b>{formatMoney(overview?.month_real_income)}</b>
                  <span>
                    <i className="outflow" />
                    Egresos reales
                  </span>
                  <b>{formatMoney(overview?.month_real_expense)}</b>
                </div>
                <div className="flow-bars" aria-label="Flujo de seis meses">
                  {overview?.flow_history.map((point) => (
                    <div key={`${point.year}-${point.month}`}>
                      <span
                        style={{
                          height: `${Math.max(3, (numeric(point.income) / maxFlow) * 54)}px`,
                        }}
                      />
                      <i
                        style={{
                          height: `${Math.max(3, (numeric(point.outflow) / maxFlow) * 54)}px`,
                        }}
                      />
                      <small>
                        {shortMonth
                          .format(new Date(point.year, point.month - 1, 1))
                          .slice(0, 3)}
                      </small>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="accounts-empty">
              Aún no tienes una cuenta activa.
            </div>
          )}
        </article>

        {showAccountForm ? <form
          className="accounts-panel accounts-new-form overflow-hidden rounded-2xl  pb-3.5  bg-white!  border border-gray-100!  dark:border-[#3b3b42]! dark:bg-[#29292e]!"
          onSubmit={createNewAccount}
        >
          <header>
            <div>
              <span className="panel-icon">
                <TablerIcon name="plus" />
              </span>
              <div>
                <h2>Nueva cuenta</h2>
                <p>Identifica dónde está tu dinero</p>
              </div>
            </div>
          </header>
          <div className="accounts-form-grid">
            <AuthInput
            className="bg-transparent!"
              compact
              id="new-account-name"
              icon="wallet"
              label="Nombre"
              placeholder="Ej. Cuenta sueldo"
              value={accountForm.name}
              onChange={(event) =>
                setAccountForm({ ...accountForm, name: event.target.value })
              }
            />
            <CompactSelector
              id="account-institution"
              label="Institución"
              placeholder="Busca BCP, Interbank…"
              options={institutions.map((institution) => ({
                value: institution.name,
                label: institution.name,
                description: institution.code,
              }))}
              value={accountForm.institution_name}
              onChange={(value) =>
                setAccountForm({ ...accountForm, institution_name: value })
              }
            />
            <AuthInput
              compact
              className="bg-transparent!"
              id="account-opening-balance"
              icon="cash"
              label="Saldo actual al crearla"
              type="number"
              min="0"
              step="0.01"
              placeholder="Ej. 1250.00"
              value={accountForm.opening_balance}
              onChange={(event) => setAccountForm({ ...accountForm, opening_balance: event.target.value })}
            />
            <CompactSelector
              id="account-type"
              label="Tipo"
              placeholder="Selecciona el tipo"
              options={accountTypes.map((type) => ({
                value: type.id,
                label: type.name,
              }))}
              value={accountForm.account_type}
              onChange={(value) =>
                setAccountForm({ ...accountForm, account_type: value })
              }
            />
            <CompactSelector
              id="account-currency"
              label="Moneda"
              placeholder="Selecciona la moneda"
              options={[
                { value: "PEN", label: "Soles (PEN)" },
                { value: "USD", label: "Dólares (USD)" },
              ]}
              value={accountForm.currency}
              onChange={(value) =>
                setAccountForm({ ...accountForm, currency: value })
              }
            />
            <AuthInput
              compact
              className="bg-transparent!"
              id="account-masked-reference"
              icon="credit-card"
              label="Últimos 4 dígitos"
              placeholder="Ej. 4831"
              inputMode="numeric"
              pattern="[0-9]{4}"
              minLength={4}
              maxLength={4}
              required={referenceRequired}
              error={referenceError}
              value={accountForm.masked_reference}
              onChange={(event) =>
                setAccountForm({
                  ...accountForm,
                  masked_reference: event.target.value
                    .replace(/\D/g, "")
                    .slice(0, 4),
                })
              }
            />
            {isCreditCard ? (
              <AuthInput
                compact
                className="bg-transparent!"
                id="account-credit-limit"
                icon="cash"
                label="Línea de crédito (opcional)"
                type="number"
                min="0.01"
                step="0.01"
                placeholder="Ej. 5000.00"
                value={accountForm.credit_limit}
                onChange={(event) =>
                  setAccountForm({
                    ...accountForm,
                    credit_limit: event.target.value,
                  })
                }
              />
            ) : null}
            <AuthInput
              compact
              className="bg-transparent!"
              icon="list-details"
              label="Descripción"
              placeholder="Descripción opcional"
              value={accountForm.description}
              onChange={(event) =>
                setAccountForm({
                  ...accountForm,
                  description: event.target.value,
                })
              }
            />
          </div>
          <button
            className="accounts-gradient-action"
            type="submit"
            disabled={!accountFormIsValid}
          >
            <TablerIcon name="plus" size={18} /> Crear cuenta
          </button>
        </form> : null}
      </section>

      <section className="accounts-panel linked-instruments overflow-hidden rounded-2xl bg-white!  border border-gray-100!  dark:border-[#3b3b42]! dark:bg-[#29292e]!">
        <header>
          <div>
            <span className="panel-icon purple">
              <TablerIcon name="credit-card" />
            </span>
            <div>
              <h2>Tarjetas y cuentas</h2>
              <p>Institución → cuenta con saldo → instrumentos vinculados</p>
            </div>
          </div>
          <strong>
            {accounts.length} {accounts.length === 1 ? "cuenta" : "cuentas"}
          </strong>
        </header>
        <div className="institution-groups ">
          {accountGroups.map(([groupName, groupAccounts]) => {
            const institution = institutionByName.get(groupName.toLowerCase());
            return (
              <article key={groupName} className="institution-group dark:bg-[#2f2f33]!">
                <div className="institution-heading dark:bg-[#2f2f33]!">
                  <BankLogo
                    code={institution?.code ?? groupName}
                    color={institution?.brand_color}
                    logoUrl={institution?.logo_url}
                    name={groupName}
                    size="sm"
                  />
                  <div>
                    <strong>{groupName}</strong>
                    <small>
                      {groupAccounts.length}{" "}
                      {groupAccounts.length === 1 ? "cuenta" : "cuentas"}
                    </small>
                  </div>
                </div>
                {groupAccounts.map((account) => (
                  <div key={account.id} className="linked-account dark:bg-[#2f2f33]!">
                    <div className="linked-account-main">
                      <span
                        className={
                          account.is_provisional ? "pending" : "linked"
                        }
                      >
                        <TablerIcon
                          name={
                            account.is_provisional ? "help-circle" : "wallet"
                          }
                          size={17}
                        />
                      </span>
                      <div>
                        <strong>{account.name}</strong>
                        <small>
                          {account.display_reference} ·{" "}
                          {formatMoney(account.balance)}
                        </small>
                      </div>
                      {account.is_provisional ? (
                        <em>Referencia Rédito provisional</em>
                      ) : (
                        <em>Cuenta</em>
                      )}
                      <button
                        type="button"
                        onClick={() => openAccountEditor(account)}
                        aria-label={`Editar ${account.name}`}
                      >
                        <TablerIcon name="pencil" size={17} />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleArchive(account)}
                        aria-label={`Archivar ${account.name}`}
                      >
                        <TablerIcon name="trash" size={17} />
                      </button>
                    </div>
                    {account.external_mappings
                      .filter(
                        (mapping) =>
                          mapping.reference_kind !== "account" ||
                          !mapping.is_primary,
                      )
                      .map((mapping) => (
                        <div className="linked-instrument-row" key={mapping.id}>
                          <span>
                            <TablerIcon
                              name={
                                mapping.reference_kind === "wallet"
                                  ? "wallet"
                                  : "credit-card"
                              }
                              size={16}
                            />
                          </span>
                          <div>
                            <strong>
                              {mapping.display_name ||
                                `${groupName} ··${mapping.masked_reference}`}
                            </strong>
                            <small>
                              {mapping.reference_kind === "card"
                                ? "Tarjeta"
                                : mapping.reference_kind === "wallet"
                                  ? "Billetera"
                                  : "Alias"}{" "}
                              ···· {mapping.masked_reference}
                            </small>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleUnlink(mapping.id)}
                          >
                            Desvincular
                          </button>
                        </div>
                      ))}
                    {(account.card_account_associations ?? []).flatMap((association) =>
                      association.account_references.map((reference) => (
                        <div
                          className="linked-instrument-row"
                          key={`${association.id}-${reference}`}
                        >
                          <span>
                            <TablerIcon name="building-bank" size={16} />
                          </span>
                          <div>
                            <strong>Cuenta asociada •{reference}</strong>
                            <small>
                              Vinculada a Tarjeta •{association.card_last4} ·{" "}
                              {association.response_source === "telegram"
                                ? "Confirmada por Telegram"
                                : "Confirmada en Integraciones"}
                            </small>
                          </div>
                        </div>
                      )),
                    )}
                  </div>
                ))}
              </article>
            );
          })}
        </div>
      </section>

      <section className="grid items-start gap-5 xl:grid-cols-[350px_minmax(0,1fr)]">
        <form
          className="grid gap-4 rounded-[28px]  p-5 shadow-[0_18px_46px_rgba(15,23,42,.08)] xl:sticky xl:top-24 bg-white!  border border-gray-100!  dark:border-[#3b3b42]! dark:bg-[#29292e]!"
          onSubmit={registerMovement}
        >
          <header className="flex items-center gap-3 border-b border-slate-100 pb-4 dark:border-white/10">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-teal-50 text-teal-600 dark:bg-teal-400/10 dark:text-teal-300">
              <TablerIcon name="arrows-exchange" size={21} />
            </span>
            <div>
              <h2 className="text-lg font-bold text-slate-950 dark:text-white">
                Registrar movimiento
              </h2>
              <p className="text-xs text-slate-400">
                Añade una operación manual
              </p>
            </div>
          </header>

          <CompactSelector
            id="movement-account"
            label="Cuenta"
            placeholder="Selecciona la cuenta"
            options={accounts.map((account) => ({
              value: account.id,
              label: account.name,
              description: account.display_reference,
            }))}
            value={movementForm.account}
            onChange={(value) =>
              setMovementForm({ ...movementForm, account: value })
            }
          />
          <CompactSelector
            id="movement-category"
            label="Categoría"
            placeholder="Selecciona la categoría"
            options={categories.map((category) => ({
              value: category.id,
              label: category.name,
              description: category.type_name,
            }))}
            value={movementForm.category}
            onChange={(value) =>
              setMovementForm({
                ...movementForm,
                category: value,
                target_account: "",
              })
            }
          />
          {isTransfer ? (
            <CompactSelector
              id="movement-target-account"
              label="Cuenta destino"
              placeholder="Selecciona destino"
              options={accounts
                .filter((account) => account.id !== movementForm.account)
                .map((account) => ({
                  value: account.id,
                  label: account.name,
                  description: account.display_reference,
                }))}
              value={movementForm.target_account}
              onChange={(value) =>
                setMovementForm({
                  ...movementForm,
                  target_account: value,
                })
              }
            />
          ) : null}
          <div className="grid grid-cols-2 gap-3">
            <AuthInput
            className="bg-transparent!"
              compact
              icon="cash"
              label="Monto"
              min="0.01"
              step="0.01"
              type="number"
              placeholder="0.00"
              value={movementForm.amount}
              onChange={(event) =>
                setMovementForm({
                  ...movementForm,
                  amount: event.target.value,
                })
              }
            />
            <AuthInput
            className="bg-transparent!"
              compact
              icon="calendar"
              label="Fecha"
              type="date"
              value={movementForm.date}
              onChange={(event) =>
                setMovementForm({
                  ...movementForm,
                  date: event.target.value,
                })
              }
            />
          </div>
          <label className="grid gap-1.5">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Detalle
            </span>
            <textarea
              className="min-h-24 w-full resize-none rounded-2xl border border-slate-200 bg-transparent! px-3.5 py-3 text-sm text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:ring-4 focus:ring-teal-500/10 dark:border-white/10  dark:text-white dark:focus:bg-white/8"
              placeholder="Ej. supermercado, pago de servicio…"
              value={movementForm.description}
              onChange={(event) =>
                setMovementForm({
                  ...movementForm,
                  description: event.target.value,
                })
              }
            />
          </label>
          <button
            className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-linear-to-r from-blue-500 to-teal-500 px-4 text-sm font-extrabold text-white shadow-[0_12px_24px_rgba(13,148,136,.18)] transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0"
            type="submit"
            disabled={
              !movementForm.account ||
              !movementForm.category ||
              numeric(movementForm.amount) <= 0 ||
              (isTransfer && !movementForm.target_account)
            }
          >
            <TablerIcon name="device-floppy" size={18} /> Guardar movimiento
          </button>
        </form>

        <article className="min-w-0 rounded-[28px]  bg-white!  border border-gray-100!  dark:border-[#3b3b42]! dark:bg-[#29292e]!">
          <header className="relative overflow-hidden border-b border-slate-100 px-5 py-5 sm:px-6 dark:border-white/10">
            <span className="pointer-events-none absolute -right-12 -top-16 size-44 rounded-full bg-teal-50/70 dark:bg-teal-400/5" />
            <div className="relative flex items-center gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-400/10 dark:text-blue-300">
                <TablerIcon name="list-details" size={21} />
              </span>
              <div>
                <h2 className="text-lg font-bold text-slate-950 dark:text-white">
                  Historial reciente
                </h2>
                <p className="text-xs text-slate-400">
                  Tus movimientos organizados por fecha
                </p>
              </div>
              <span className="ml-auto rounded-full bg-slate-100 px-3 py-1.5 text-[11px] font-bold text-slate-500 dark:bg-white/8 dark:text-slate-300">
                {filteredTransactions.length}{" "}
                {filteredTransactions.length === 1
                  ? "movimiento"
                  : "movimientos"}
              </span>
            </div>
          </header>

          <div className="grid gap-2  p-4 sm:grid-cols-2 xl:grid-cols-[minmax(150px,1.35fr)_repeat(3,minmax(130px,1fr))] bg-white!  border border-gray-100!  dark:border-[#3b3b42]! dark:bg-[#29292e]!">
            <label className="relative min-w-0">
              <span className="pointer-events-none absolute left-3 top-1/2 z-1 -translate-y-1/2 text-slate-400">
                <TablerIcon name="search" size={16} />
              </span>
              <input
                aria-label="Buscar movimientos"
                className="h-11 w-full rounded-xl border border-slate-200 bg-transparent! pl-9 pr-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 dark:border-white/10  dark:text-white"
                placeholder="Buscar detalle…"
                value={filters.search}
                onChange={(event) =>
                  changeHistoryFilter("search", event.target.value)
                }
              />
            </label>
            <CompactSelector
              id="filter-account"
              placeholder="Todas las cuentas"
              options={[
                { value: "", label: "Todas las cuentas" },
                ...accounts.map((account) => ({
                  value: account.id,
                  label: account.name,
                })),
              ]}
              value={filters.account}
              onChange={(value) => changeHistoryFilter("account", value)}
            />
            <CompactSelector
              id="filter-category"
              placeholder="Todas las categorías"
              options={[
                { value: "", label: "Todas las categorías" },
                ...categories.map((category) => ({
                  value: category.id,
                  label: category.name,
                })),
              ]}
              value={filters.category}
              onChange={(value) => changeHistoryFilter("category", value)}
            />
            <input
              aria-label="Filtrar por período"
              className="h-11 rounded-xl border border-slate-200 bg-transparent! px-3 text-sm text-slate-600 outline-none transition focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 dark:border-white/10  dark:text-slate-200"
              type="month"
              value={filters.period}
              onChange={(event) =>
                changeHistoryFilter("period", event.target.value)
              }
            />
          </div>

          <div className="flex flex-wrap gap-2 px-4 py-3 sm:px-6 bg-white!  border border-gray-100!  dark:border-[#3b3b42]! dark:bg-[#29292e]!">
            {(
              [
                ["all", "Todos"],
                ["income", "Ingresos"],
                ["expense", "Egresos"],
                ["recent", "Últimos 7 días"],
              ] as const
            ).map(([value, label]) => {
              const active = filters.quick === value;
              return (
                <button
                  key={value}
                  type="button"
                  className={`h-9 rounded-full border px-4 text-xs font-bold transition cursor-pointer ${
                    active
                      ? "border-indigo-600 bg-indigo-600 text-white shadow-[0_8px_18px_rgba(79,70,229,.2)]"
                      : "border-slate-200 bg-transparent! text-slate-600 hover:border-indigo-300 hover:text-indigo-600 dark:border-white/10  dark:text-slate-300 dark:hover:border-indigo-400 dark:hover:text-indigo-300"
                  }`}
                  onClick={() => changeHistoryFilter("quick", value)}
                  aria-pressed={active}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {groupedTransactions.length ? (
            <div>
              {groupedTransactions.map(([date, movements]) => (
                <section key={date}>
                  <div className="border-b border-slate-100 bg-slate-50/80 px-5 py-2.5 sm:px-6 dark:border-[#18233d] dark:bg-[#29292e]">
                    <p className="text-[10px] font-extrabold uppercase tracking-[.14em] text-slate-400">
                      {formatMovementDate(date)}
                    </p>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-white/10">
                    {movements.map((movement) => {
                      const positive = movementSign(movement) === "+";
                      const editable = movementIsEditable(movement);
                      return (
                        <article
                          key={movement.id}
                          className="group flex items-center gap-3 px-4 py-3.5 transition hover:bg-slate-50/70 sm:px-6 dark:hover:bg-white/[.025]"
                        >
                          <span
                            className={`grid size-11 shrink-0 place-items-center rounded-2xl ${
                              positive
                                ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-400/10 dark:text-emerald-300"
                                : "bg-rose-50 text-rose-500 dark:bg-rose-400/10 dark:text-rose-300"
                            }`}
                          >
                            <TablerIcon
                              name={
                                movement.flow_direction.includes("transfer")
                                  ? "arrows-exchange"
                                  : positive
                                    ? "arrow-down-left"
                                    : "arrow-up-right"
                              }
                              size={20}
                            />
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <strong className="truncate text-sm text-slate-950 dark:text-white">
                                {movement.description || movement.category_name}
                              </strong>
                              <span
                                className={`rounded-full px-2 py-1 text-[9px] font-extrabold ${
                                  positive
                                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300"
                                    : "bg-rose-50 text-rose-600 dark:bg-rose-400/10 dark:text-rose-300"
                                }`}
                              >
                                {movement.category_name}
                              </span>
                            </div>
                            <p className="mt-1 truncate text-xs text-slate-400">
                              {movement.account_name} ·{" "}
                              {movement.source === "agent"
                                ? "Detectado por Rédito"
                                : "Registro manual"}
                            </p>
                          </div>

                          <div className="ml-auto shrink-0 text-right">
                            <strong
                              className={`text-sm ${
                                positive ? "text-emerald-600" : "text-rose-500"
                              }`}
                            >
                              {movementSign(movement)}{" "}
                              {formatMoney(movement.amount)}
                            </strong>
                            <p className="mt-1 text-[10px] text-slate-400">
                              Saldo{" "}
                              {movement.balance_after === null
                                ? "—"
                                : formatMoney(movement.balance_after)}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              className="grid size-9 place-items-center rounded-xl text-slate-400 transition hover:bg-blue-50 hover:text-blue-600 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent dark:hover:bg-blue-400/10 dark:hover:text-blue-300"
                              onClick={() => openMovementEditor(movement)}
                              disabled={!editable}
                              title={
                                editable
                                  ? "Editar movimiento"
                                  : "Gestiona este movimiento desde su módulo de origen"
                              }
                              aria-label={`Editar ${movement.description || movement.category_name}`}
                            >
                              <TablerIcon name="pencil" size={17} />
                            </button>
                            <button
                              type="button"
                              className="grid size-9 place-items-center rounded-xl text-slate-400 transition hover:bg-rose-50 hover:text-rose-500 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent dark:hover:bg-rose-400/10 dark:hover:text-rose-300"
                              onClick={() => setDeletingMovement(movement)}
                              disabled={!editable}
                              title={
                                editable
                                  ? "Eliminar movimiento"
                                  : "Gestiona este movimiento desde su módulo de origen"
                              }
                              aria-label={`Eliminar ${movement.description || movement.category_name}`}
                            >
                              <TablerIcon name="trash" size={17} />
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <div className="grid min-h-72 place-items-center px-6 py-12 text-center">
              <div>
                <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-white/8">
                  <TablerIcon name="search-off" size={27} />
                </span>
                <h3 className="mt-4 text-base font-bold text-slate-800 dark:text-white">
                  No encontramos movimientos
                </h3>
                <p className="mt-1 text-sm text-slate-400">
                  Prueba cambiando los filtros o registra una operación.
                </p>
              </div>
            </div>
          )}
          {filteredTransactions.length > HISTORY_PAGE_SIZE ? (
            <footer className="flex flex-col gap-3 border-t border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 dark:border-[#18233d]">
              <p className="text-xs text-slate-400">
                Mostrando {(visibleHistoryPage - 1) * HISTORY_PAGE_SIZE + 1}–
                {Math.min(
                  visibleHistoryPage * HISTORY_PAGE_SIZE,
                  filteredTransactions.length,
                )}{" "}
                de {filteredTransactions.length}
              </p>
              <nav
                className="flex items-center gap-1.5"
                aria-label="Paginación del historial"
              >
                <button
                  type="button"
                  className="grid size-9 place-items-center rounded-xl border border-slate-200 text-slate-500 transition hover:border-teal-400 hover:text-teal-600 disabled:cursor-not-allowed disabled:opacity-35 dark:border-[#273451] dark:text-slate-300"
                  onClick={() =>
                    setHistoryPage((current) => Math.max(1, current - 1))
                  }
                  disabled={visibleHistoryPage === 1}
                  aria-label="Página anterior"
                >
                  <TablerIcon name="chevron-left" size={16} />
                </button>
                {Array.from(
                  { length: historyPageCount },
                  (_, index) => index + 1,
                )
                  .filter(
                    (page) =>
                      page === 1 ||
                      page === historyPageCount ||
                      Math.abs(page - visibleHistoryPage) <= 1,
                  )
                  .map((page, index, pages) => (
                    <div className="contents" key={page}>
                      {index > 0 && page - pages[index - 1] > 1 ? (
                        <span className="grid size-9 place-items-center text-xs text-slate-400">
                          …
                        </span>
                      ) : null}
                      <button
                        type="button"
                        className={`size-9 rounded-xl text-xs font-extrabold transition ${
                          page === visibleHistoryPage
                            ? "bg-teal-500 text-white shadow-[0_8px_18px_rgba(20,184,166,.22)]"
                            : "border border-slate-200 text-slate-500 hover:border-teal-400 hover:text-teal-600 dark:border-[#273451] dark:text-slate-300"
                        }`}
                        onClick={() => setHistoryPage(page)}
                        aria-current={
                          page === visibleHistoryPage ? "page" : undefined
                        }
                      >
                        {page}
                      </button>
                    </div>
                  ))}
                <button
                  type="button"
                  className="grid size-9 place-items-center rounded-xl border border-slate-200 text-slate-500 transition hover:border-teal-400 hover:text-teal-600 disabled:cursor-not-allowed disabled:opacity-35 dark:border-[#273451] dark:text-slate-300"
                  onClick={() =>
                    setHistoryPage((current) =>
                      Math.min(historyPageCount, current + 1),
                    )
                  }
                  disabled={visibleHistoryPage === historyPageCount}
                  aria-label="Página siguiente"
                >
                  <TablerIcon name="chevron-right" size={16} />
                </button>
              </nav>
            </footer>
          ) : null}
        </article>
      </section>

      {editingMovement ? (
        <div
          className="fixed inset-0 z-[500] grid place-items-center bg-slate-950/55 p-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(event) => {
            if (event.currentTarget === event.target) setEditingMovement(null);
          }}
        >
          <form
            className="grid max-h-[92vh] w-full max-w-xl gap-4 overflow-y-auto rounded-[28px] border border-slate-200 bg-white p-5 shadow-2xl dark:border-white/10 dark:bg-slate-950"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-movement-title"
            onSubmit={saveEditedMovement}
          >
            <header className="flex items-start gap-3 border-b border-slate-100 pb-4 dark:border-white/10">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-400/10 dark:text-blue-300">
                <TablerIcon name="pencil" size={20} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-extrabold uppercase tracking-[.16em] text-teal-600">
                  Movimiento financiero
                </p>
                <h2
                  id="edit-movement-title"
                  className="text-xl font-bold text-slate-950 dark:text-white"
                >
                  Editar movimiento
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Al guardar, Rédito recalculará el saldo y la conciliación del
                  presupuesto.
                </p>
              </div>
              <button
                type="button"
                className="grid size-9 shrink-0 place-items-center rounded-full border border-slate-200 text-slate-500 transition hover:border-teal-400 hover:text-teal-600 dark:border-white/10"
                onClick={() => setEditingMovement(null)}
                aria-label="Cerrar editor de movimiento"
              >
                <TablerIcon name="x" size={18} />
              </button>
            </header>

            {editingMovement.source === "agent" ? (
              <div className="flex items-center gap-2 rounded-2xl bg-teal-50 px-3 py-2.5 text-xs text-teal-800 dark:bg-teal-400/10 dark:text-teal-200">
                <TablerIcon name="sparkles" size={17} />
                <span>
                  Este movimiento fue detectado por Rédito y puede corregirse
                  sin crear un duplicado.
                </span>
              </div>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2">
              <CompactSelector
                id="edit-movement-account"
                label="Cuenta afectada"
                placeholder="Selecciona la cuenta"
                options={accounts.map((account) => ({
                  value: account.id,
                  label: account.name,
                  description: account.display_reference,
                }))}
                value={movementEditForm.account}
                onChange={(value) =>
                  setMovementEditForm({
                    ...movementEditForm,
                    account: value,
                  })
                }
              />
              <CompactSelector
                id="edit-movement-category"
                label="Categoría"
                placeholder="Selecciona la categoría"
                options={categories
                  .filter(
                    (category) =>
                      !category.type_name.toLowerCase().includes("transfer"),
                  )
                  .map((category) => ({
                    value: category.id,
                    label: category.name,
                    description: category.type_name,
                  }))}
                value={movementEditForm.category}
                onChange={(value) =>
                  setMovementEditForm({
                    ...movementEditForm,
                    category: value,
                  })
                }
              />
              <AuthInput
                compact
                icon="cash"
                label="Monto"
                min="0.01"
                step="0.01"
                type="number"
                value={movementEditForm.amount}
                onChange={(event) =>
                  setMovementEditForm({
                    ...movementEditForm,
                    amount: event.target.value,
                  })
                }
              />
              <AuthInput
                compact
                icon="calendar"
                label="Fecha"
                type="date"
                value={movementEditForm.date}
                onChange={(event) =>
                  setMovementEditForm({
                    ...movementEditForm,
                    date: event.target.value,
                  })
                }
              />
            </div>
            <label className="grid gap-1.5">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Detalle
              </span>
              <textarea
                className="min-h-24 w-full resize-none rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:ring-4 focus:ring-teal-500/10 dark:border-white/10 dark:bg-white/5 dark:text-white"
                placeholder="Describe el movimiento"
                value={movementEditForm.description}
                onChange={(event) =>
                  setMovementEditForm({
                    ...movementEditForm,
                    description: event.target.value,
                  })
                }
              />
            </label>
            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end dark:border-white/10">
              <button
                type="button"
                className="h-10 rounded-xl border border-slate-200 px-4 text-sm font-bold text-slate-600 transition hover:border-slate-300 dark:border-white/10 dark:text-slate-300"
                onClick={() => setEditingMovement(null)}
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={
                  !movementEditForm.account ||
                  !movementEditForm.category ||
                  numeric(movementEditForm.amount) <= 0
                }
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-linear-to-r from-blue-500 to-teal-500 px-5 text-sm font-extrabold text-white shadow-[0_10px_20px_rgba(13,148,136,.16)] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <TablerIcon name="device-floppy" size={17} /> Guardar cambios
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {deletingMovement ? (
        <div
          className="fixed inset-0 z-[500] grid place-items-center bg-slate-950/55 p-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(event) => {
            if (event.currentTarget === event.target) setDeletingMovement(null);
          }}
        >
          <section
            className="grid w-full max-w-md gap-4 rounded-[28px] border border-slate-200 bg-white p-5 shadow-2xl dark:border-white/10 dark:bg-slate-950"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-movement-title"
          >
            <span className="grid size-12 place-items-center rounded-2xl bg-rose-50 text-rose-500 dark:bg-rose-400/10 dark:text-rose-300">
              <TablerIcon name="trash" size={22} />
            </span>
            <div>
              <h2
                id="delete-movement-title"
                className="text-xl font-bold text-slate-950 dark:text-white"
              >
                ¿Eliminar este movimiento?
              </h2>
              <p className="mt-1 text-sm leading-6 text-slate-500">
                Se retirará{" "}
                <strong>{formatMoney(deletingMovement.amount)}</strong> del
                historial visible y se recalculará el saldo de{" "}
                <strong>{deletingMovement.account_name}</strong>. El registro
                técnico se conservará para auditoría.
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 px-3.5 py-3 dark:bg-white/5">
              <strong className="block truncate text-sm text-slate-800 dark:text-white">
                {deletingMovement.description || deletingMovement.category_name}
              </strong>
              <span className="mt-1 block text-xs text-slate-400">
                {formatMovementDate(deletingMovement.date)} ·{" "}
                {deletingMovement.category_name}
              </span>
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                className="h-10 rounded-xl border border-slate-200 px-4 text-sm font-bold text-slate-600 dark:border-white/10 dark:text-slate-300"
                onClick={() => setDeletingMovement(null)}
              >
                Conservar
              </button>
              <button
                type="button"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-rose-500 px-5 text-sm font-extrabold text-white transition hover:bg-rose-600"
                onClick={() => void confirmDeleteMovement()}
              >
                <TablerIcon name="trash" size={17} /> Sí, eliminar
              </button>
            </div>
          </section>
        </div>
      ) : null}

      {editingAccount ? (
        <div
          className="fixed inset-0 z-[500] grid place-items-center bg-slate-950/55 p-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(event) => {
            if (event.currentTarget === event.target) setEditingAccount(null);
          }}
        >
          <form
            className="grid max-h-[92vh] w-full max-w-2xl gap-4 overflow-y-auto rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-white/10 dark:bg-slate-950"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-account-title"
            onSubmit={saveEditedAccount}
          >
            <header className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[.16em] text-teal-600">
                  Tarjetas y cuentas
                </p>
                <h2
                  id="edit-account-title"
                  className="text-xl font-bold text-slate-950 dark:text-white"
                >
                  Editar tarjeta o cuenta
                </h2>
                <p className="text-xs text-slate-500">
                  Actualiza los datos que Rédito utiliza para reconocer tus
                  movimientos.
                </p>
              </div>
              <button
                type="button"
                className="grid size-9 shrink-0 place-items-center rounded-full border border-slate-200 text-slate-500 transition hover:border-teal-400 hover:text-teal-600 dark:border-white/10"
                onClick={() => setEditingAccount(null)}
                aria-label="Cerrar editor"
              >
                <TablerIcon name="x" size={18} />
              </button>
            </header>
            <div className="grid gap-3 sm:grid-cols-2">
              <AuthInput
                compact
                icon="wallet"
                label="Nombre"
                value={editForm.name}
                onChange={(event) =>
                  setEditForm({ ...editForm, name: event.target.value })
                }
              />
              <CompactSelector
                id="edit-account-institution"
                label="Institución"
                placeholder="Busca BCP, Interbank…"
                options={institutions.map((institution) => ({
                  value: institution.name,
                  label: institution.name,
                  description: institution.code,
                }))}
                value={editForm.institution_name}
                onChange={(value) =>
                  setEditForm({ ...editForm, institution_name: value })
                }
              />
              <CompactSelector
                id="edit-account-type"
                label="Tipo"
                placeholder="Selecciona el tipo"
                options={accountTypes.map((type) => ({
                  value: type.id,
                  label: type.name,
                }))}
                value={editForm.account_type}
                onChange={(value) =>
                  setEditForm({ ...editForm, account_type: value })
                }
              />
              <CompactSelector
                id="edit-account-currency"
                label="Moneda"
                placeholder="Selecciona la moneda"
                options={[
                  { value: "PEN", label: "Soles (PEN)" },
                  { value: "USD", label: "Dólares (USD)" },
                ]}
                value={editForm.currency}
                onChange={(value) =>
                  setEditForm({ ...editForm, currency: value })
                }
              />
              <AuthInput
                compact
                icon="credit-card"
                label="Últimos 4 dígitos"
                inputMode="numeric"
                pattern="[0-9]{4}"
                minLength={4}
                maxLength={4}
                required={editReferenceRequired}
                error={editReferenceError}
                value={editForm.masked_reference}
                onChange={(event) =>
                  setEditForm({
                    ...editForm,
                    masked_reference: event.target.value
                      .replace(/\D/g, "")
                      .slice(0, 4),
                  })
                }
              />
              {editIsCreditCard ? (
                <AuthInput
                  compact
                  icon="cash"
                  label="Línea de crédito (opcional)"
                  type="number"
                  min="0.01"
                  step="0.01"
                  placeholder="Ej. 5000.00"
                  value={editForm.credit_limit}
                  onChange={(event) =>
                    setEditForm({
                      ...editForm,
                      credit_limit: event.target.value,
                    })
                  }
                />
              ) : null}
              <AuthInput
                compact
                icon="list-details"
                label="Descripción"
                value={editForm.description}
                onChange={(event) =>
                  setEditForm({ ...editForm, description: event.target.value })
                }
              />
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                className="h-10 rounded-xl border border-slate-200 px-4 text-sm font-bold text-slate-600 dark:border-white/10 dark:text-slate-300"
                onClick={() => setEditingAccount(null)}
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!editFormIsValid}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-linear-to-r from-blue-500 to-teal-500 px-5 text-sm font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-45"
              >
                <TablerIcon name="device-floppy" size={17} /> Guardar cambios
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}

export default Accounts;
