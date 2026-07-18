import { type FormEvent, useEffect, useMemo, useState } from "react";
import TablerIcon from "../components/TablerIcon";
import { useToast } from "../components/Toast/useToast";
import { getApiErrorMessage } from "../utils/api";
import {
  createAccount,
  createTransaction,
  getAccountTypes,
  getAccounts,
  getCategories,
  getTransactions,
  type Account,
  type AccountType,
  type Category,
  type WalletTransaction,
} from "../utils/financeApi";

const currencyFormatter = new Intl.NumberFormat("es-PE", {
  style: "currency",
  currency: "PEN",
});

const todayInputValue = () => new Date().toISOString().slice(0, 10);
const parseMoney = (value: string | number | null | undefined) => Number(value ?? 0) || 0;
const formatMoney = (value: string | number | null | undefined) => currencyFormatter.format(parseMoney(value));

function Accounts() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountTypes, setAccountTypes] = useState<AccountType[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [accountForm, setAccountForm] = useState({ name: "", description: "", account_type: "" });
  const [transactionForm, setTransactionForm] = useState({
    account: "",
    category: "",
    amount: "",
    date: todayInputValue(),
    description: "",
    target_account: "",
  });
  const { show } = useToast();

  const totalBalance = useMemo(
    () => accounts.reduce((total, account) => total + parseMoney(account.balance), 0),
    [accounts],
  );

  const loadData = async () => {
    setLoading(true);
    try {
      const [nextAccounts, nextTypes, nextCategories, nextTransactions] = await Promise.all([
        getAccounts(),
        getAccountTypes(),
        getCategories(),
        getTransactions(),
      ]);
      setAccounts(nextAccounts);
      setAccountTypes(nextTypes);
      setCategories(nextCategories);
      setTransactions(nextTransactions);
      const preferredAccount = [...nextAccounts].sort(
        (first, second) => parseMoney(second.balance) - parseMoney(first.balance),
      )[0];
      setAccountForm((current) => ({ ...current, account_type: current.account_type || nextTypes[0]?.id || "" }));
      setTransactionForm((current) => ({
        ...current,
        account: current.account || preferredAccount?.id || "",
        category: current.category || nextCategories[0]?.id || "",
      }));
    } catch (error) {
      show({
        title: "No se pudo cargar cuentas",
        message: getApiErrorMessage(error),
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleCreateAccount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!accountForm.name.trim() || !accountForm.account_type) return;
    try {
      await createAccount({
        name: accountForm.name.trim(),
        description: accountForm.description.trim() || null,
        account_type: accountForm.account_type,
      });
      setAccountForm({ name: "", description: "", account_type: accountTypes[0]?.id || "" });
      show({ title: "Cuenta creada", message: "Tu cuenta ya aparece en el ledger.", type: "success" });
      await loadData();
    } catch (error) {
      show({ title: "Error al crear cuenta", message: getApiErrorMessage(error), type: "error" });
    }
  };

  const handleCreateTransaction = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!transactionForm.account || !transactionForm.category || parseMoney(transactionForm.amount) <= 0) return;
    const category = categories.find((item) => item.id === transactionForm.category);
    try {
      await createTransaction({
        account: transactionForm.account,
        category: transactionForm.category,
        amount: transactionForm.amount,
        date: transactionForm.date,
        description: transactionForm.description.trim() || null,
        target_account: category?.type_name === "Transferencia" ? transactionForm.target_account || null : null,
      });
      setTransactionForm((current) => ({ ...current, amount: "", description: "" }));
      show({ title: "Movimiento registrado", message: "El saldo de la cuenta fue actualizado.", type: "success" });
      await loadData();
    } catch (error) {
      show({ title: "Error al registrar movimiento", message: getApiErrorMessage(error), type: "error" });
    }
  };

  return (
    <div className="finance-workspace">
      <section className="workspace-header">
        <div>
          <p className="eyebrow">Ledger financiero</p>
          <h1>Cuentas y movimientos</h1>
          <p className="page-copy">Registra dinero real para alimentar tu dashboard, presupuesto e historial.</p>
        </div>
        <strong>{formatMoney(totalBalance)}</strong>
      </section>

      <section className="workspace-grid">
        <article className="dashboard-panel">
          <header>
            <div>
              <p className="eyebrow">Cuentas</p>
              <h2>Saldos activos</h2>
            </div>
          </header>
          {loading ? <div className="inline-empty">Cargando...</div> : accounts.length ? (
            <ul className="account-list">
              {accounts.map((account) => (
                <li key={account.id}>
                  <span><TablerIcon name="wallet" /> {account.name}</span>
                  <strong>{formatMoney(account.balance)}</strong>
                  <small>{account.account_type_name}</small>
                </li>
              ))}
            </ul>
          ) : (
            <div className="inline-empty">Agrega tu primera cuenta para iniciar el control real.</div>
          )}
        </article>

        <form className="dashboard-panel form-panel" onSubmit={handleCreateAccount}>
          <header><h2>Nueva cuenta</h2></header>
          <label>Nombre<input value={accountForm.name} onChange={(event) => setAccountForm({ ...accountForm, name: event.target.value })} placeholder="Ej. Cuenta de ahorros" /></label>
          <label>Tipo<select value={accountForm.account_type} onChange={(event) => setAccountForm({ ...accountForm, account_type: event.target.value })}>{accountTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}</select></label>
          <label>Descripción<input value={accountForm.description} onChange={(event) => setAccountForm({ ...accountForm, description: event.target.value })} placeholder="Opcional" /></label>
          <button className="primary-action" type="submit" disabled={!accountForm.name.trim() || !accountForm.account_type}>Crear cuenta</button>
        </form>

        <form className="dashboard-panel form-panel" onSubmit={handleCreateTransaction}>
          <header><h2>Registrar movimiento</h2></header>
          <label>Cuenta<select value={transactionForm.account} onChange={(event) => setTransactionForm({ ...transactionForm, account: event.target.value })}>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>
          <label>Categoría<select value={transactionForm.category} onChange={(event) => setTransactionForm({ ...transactionForm, category: event.target.value })}>{categories.map((category) => <option key={category.id} value={category.id}>{category.type_name} · {category.name}</option>)}</select></label>
          <label>Monto<input type="number" min="0" step="0.01" value={transactionForm.amount} onChange={(event) => setTransactionForm({ ...transactionForm, amount: event.target.value })} placeholder="0.00" /></label>
          <label>Fecha<input type="date" value={transactionForm.date} onChange={(event) => setTransactionForm({ ...transactionForm, date: event.target.value })} /></label>
          <label>Detalle<input value={transactionForm.description} onChange={(event) => setTransactionForm({ ...transactionForm, description: event.target.value })} placeholder="Ej. supermercado" /></label>
          <button
            className="primary-action"
            type="submit"
            disabled={!transactionForm.account || !transactionForm.category || parseMoney(transactionForm.amount) <= 0}
          >
            Guardar movimiento
          </button>
        </form>

        <article className="dashboard-panel wide-panel">
          <header><h2>Historial reciente</h2></header>
          {transactions.length ? (
            <ul className="transaction-list">
              {transactions.map((transaction) => (
                <li key={transaction.id}>
                  <div><strong>{transaction.category_name}</strong><span>{transaction.account_name} · {transaction.date}</span></div>
                  <b>{formatMoney(transaction.amount)}</b>
                </li>
              ))}
            </ul>
          ) : (
            <div className="inline-empty">Aún no hay movimientos registrados.</div>
          )}
        </article>
      </section>
    </div>
  );
}

export default Accounts;
