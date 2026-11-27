import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { getApiErrorMessage } from "../utils/api";
import {
  createInvestmentOperation,
  getAccounts,
  getMarketAssets,
  getPortfolio,
  type Account,
  type InvestmentOperation,
  type InvestmentPosition,
  type MarketAsset,
  type PortfolioSummary,
} from "../utils/financeApi";
import { useToast } from "../components/Toast/useToast";

const currencyFormatter = new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" });
const todayInputValue = () => new Date().toISOString().slice(0, 10);
const parseMoney = (value: string | number | null | undefined) => Number(value ?? 0) || 0;
const formatMoney = (value: string | number | null | undefined) => currencyFormatter.format(parseMoney(value));

const emptySummary: PortfolioSummary = {
  market_value: 0,
  invested_amount: 0,
  gain_loss: 0,
  gain_loss_percent: 0,
  daily_gain_loss: 0,
  monthly_gain_loss: 0,
  annual_gain_loss: 0,
  positions_count: 0,
  allocation: [],
};

function Investments() {
  const [summary, setSummary] = useState<PortfolioSummary>(emptySummary);
  const [positions, setPositions] = useState<InvestmentPosition[]>([]);
  const [assets, setAssets] = useState<MarketAsset[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState({
    asset: "",
    account: "",
    kind: "BUY" as InvestmentOperation["kind"],
    quantity: "",
    price: "",
    amount: "",
    date: todayInputValue(),
    notes: "",
  });
  const { show } = useToast();

  const filteredAssets = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return assets;
    return assets.filter((asset) =>
      `${asset.symbol} ${asset.name} ${asset.asset_type_name}`.toLowerCase().includes(query),
    );
  }, [assets, search]);

  const loadData = useCallback(async () => {
    try {
      const [portfolio, nextAssets, nextAccounts] = await Promise.all([
        getPortfolio(),
        getMarketAssets(),
        getAccounts(),
      ]);
      setSummary(portfolio.summary);
      setPositions(portfolio.results);
      setAssets(nextAssets);
      setAccounts(nextAccounts);
      setForm((current) => ({
        ...current,
        asset: current.asset || nextAssets[0]?.id || "",
        account: current.account || nextAccounts.find((account) => !account.is_provisional)?.id || "",
      }));
    } catch (error) {
      show({ title: "No se pudo cargar portafolio", message: getApiErrorMessage(error), type: "error" });
    }
  }, [show]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadData(), 0);
    return () => window.clearTimeout(timer);
  }, [loadData]);

  const handleOperation = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const needsUnits = form.kind === "BUY" || form.kind === "SELL";
    if (!form.asset || !form.account || (needsUnits && (parseMoney(form.quantity) <= 0 || parseMoney(form.price) < 0))) return;
    try {
      await createInvestmentOperation({
        asset: form.asset,
        account: form.account,
        kind: form.kind,
        quantity: needsUnits ? form.quantity : "0",
        price: needsUnits ? form.price : "0",
        amount: needsUnits ? undefined : form.amount,
        date: form.date,
        notes: form.notes.trim() || null,
      });
      setForm((current) => ({ ...current, quantity: "", price: "", amount: "", notes: "" }));
      show({
        title: "Operación conciliada",
        message: form.kind === "BUY"
          ? "El efectivo bajó y la posición aumentó sin inflar tu patrimonio."
          : "La cuenta y el portafolio ya reflejan la misma operación.",
        type: "success",
      });
      await loadData();
    } catch (error) {
      show({ title: "Error al registrar operación", message: getApiErrorMessage(error), type: "error" });
    }
  };

  return (
    <div className="finance-workspace">
      <section className="workspace-header">
        <div>
          <p className="eyebrow">Portafolio conciliado</p>
          <h1>Inversiones</h1>
          <p className="page-copy">Cada operación nace en una cuenta y actualiza la posición una sola vez.</p>
        </div>
        <strong>{formatMoney(summary.market_value)}</strong>
      </section>

      <section className="finance-summary-grid">
        <article className="finance-summary-card"><span>Invertido</span><strong>{formatMoney(summary.invested_amount)}</strong><small>Costo base</small></article>
        <article className="finance-summary-card"><span>Valor de mercado</span><strong>{formatMoney(summary.market_value)}</strong><small>{summary.positions_count} posiciones</small></article>
        <article className="finance-summary-card"><span>Ganancia total</span><strong>{formatMoney(summary.gain_loss)}</strong><small>{summary.gain_loss_percent}%</small></article>
        <article className="finance-summary-card"><span>Año</span><strong>{formatMoney(summary.annual_gain_loss)}</strong><small>Variación estimada</small></article>
      </section>

      <section className="workspace-grid">
        <article className="dashboard-panel wide-panel">
          <header><div><p className="eyebrow">Posiciones</p><h2>Tu cartera</h2></div></header>
          {positions.length ? (
            <div className="investment-table">
              {positions.map((position) => (
                <article key={position.id}>
                  <div><strong>{position.asset_symbol}</strong><span>{position.asset_name}</span></div>
                  <span>{position.asset_type}</span>
                  <span>{Number(position.quantity).toFixed(4)}</span>
                  <strong>{formatMoney(position.market_value)}</strong>
                  <b className={parseMoney(position.gain_loss) >= 0 ? "positive-text" : "danger-text"}>{formatMoney(position.gain_loss)}</b>
                </article>
              ))}
            </div>
          ) : <div className="inline-empty">Compra un activo del catálogo para crear tu primera posición.</div>}
        </article>

        <article className="dashboard-panel">
          <header><div><p className="eyebrow">Catálogo Rédito</p><h2>Buscar activo</h2></div></header>
          <input className="investment-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Símbolo, nombre o tipo..." />
          <div className="asset-catalog-list">
            {filteredAssets.slice(0, 12).map((asset) => (
              <button type="button" key={asset.id} className={form.asset === asset.id ? "active" : ""} onClick={() => setForm({ ...form, asset: asset.id })}>
                <strong>{asset.symbol}</strong>
                <span>{asset.name}</span>
                <small>{asset.asset_type_name}</small>
              </button>
            ))}
          </div>
          <small className="page-copy">Los activos son administrados por el sistema. Los activos manuales quedan como alternativa identificada.</small>
        </article>

        <form className="dashboard-panel form-panel compact-finance-form" onSubmit={handleOperation}>
          <header><div><p className="eyebrow">Operación enlazada</p><h2>Registrar inversión</h2></div></header>
          <label>Tipo<select value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value as InvestmentOperation["kind"] })}><option value="BUY">Compra</option><option value="SELL">Venta</option><option value="DIVIDEND">Dividendo</option><option value="INTEREST">Interés</option></select></label>
          <label>Activo<select value={form.asset} onChange={(event) => setForm({ ...form, asset: event.target.value })}>{assets.map((asset) => <option key={asset.id} value={asset.id}>{asset.symbol} · {asset.name}</option>)}</select></label>
          <label>Cuenta<select value={form.account} onChange={(event) => setForm({ ...form, account: event.target.value })}>{accounts.filter((account) => !account.is_provisional).map((account) => <option key={account.id} value={account.id}>{account.name} · {formatMoney(account.balance)}</option>)}</select></label>
          {form.kind === "BUY" || form.kind === "SELL" ? (
            <div className="form-grid-two">
              <label>Cantidad<input type="number" min="0" step="0.0001" value={form.quantity} onChange={(event) => setForm({ ...form, quantity: event.target.value })} placeholder="0.0000" /></label>
              <label>Precio<input type="number" min="0" step="0.0001" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} placeholder="0.0000" /></label>
            </div>
          ) : (
            <label>Importe<input type="number" min="0" step="0.01" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} placeholder="0.00" /></label>
          )}
          <label>Fecha<input type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} /></label>
          <label>Nota<input value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} placeholder="Opcional" /></label>
          <button className="primary-action compact-action" type="submit" disabled={!form.asset || !form.account}>Registrar operación</button>
        </form>
      </section>
    </div>
  );
}

export default Investments;
