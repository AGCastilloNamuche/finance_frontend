import { type FormEvent, useEffect, useState } from "react";
import { getApiErrorMessage } from "../utils/api";
import {
  createInvestmentPosition,
  createMarketAsset,
  getMarketAssets,
  getMarketAssetTypes,
  getPortfolio,
  type InvestmentPosition,
  type MarketAsset,
  type MarketAssetType,
  type PortfolioSummary,
} from "../utils/financeApi";
import { useToast } from "../components/Toast/useToast";

const currencyFormatter = new Intl.NumberFormat("es-PE", {
  style: "currency",
  currency: "PEN",
});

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
  const [assetTypes, setAssetTypes] = useState<MarketAssetType[]>([]);
  const [assetForm, setAssetForm] = useState({
    symbol: "",
    name: "",
    current_price: "",
    market_asset_type: "",
    risk_level: "MEDIUM" as MarketAsset["risk_level"],
    annual_return_percent: "",
  });
  const [positionForm, setPositionForm] = useState({
    asset: "",
    quantity: "",
    average_purchase_price: "",
    date_invested: todayInputValue(),
  });
  const { show } = useToast();

  const loadData = async () => {
    try {
      const [portfolio, nextAssets, nextTypes] = await Promise.all([
        getPortfolio(),
        getMarketAssets(),
        getMarketAssetTypes(),
      ]);
      setSummary(portfolio.summary);
      setPositions(portfolio.results);
      setAssets(nextAssets);
      setAssetTypes(nextTypes);
      setAssetForm((current) => ({ ...current, market_asset_type: current.market_asset_type || nextTypes[0]?.id || "" }));
      setPositionForm((current) => ({ ...current, asset: current.asset || nextAssets[0]?.id || "" }));
    } catch (error) {
      show({ title: "No se pudo cargar portafolio", message: getApiErrorMessage(error), type: "error" });
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleCreateAsset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!assetForm.symbol.trim() || !assetForm.name.trim() || !assetForm.market_asset_type) return;
    try {
      await createMarketAsset({
        symbol: assetForm.symbol.trim().toUpperCase(),
        name: assetForm.name.trim(),
        current_price: assetForm.current_price || "0",
        market_asset_type: assetForm.market_asset_type,
        risk_level: assetForm.risk_level,
        annual_return_percent: assetForm.annual_return_percent || "0",
      });
      setAssetForm((current) => ({ ...current, symbol: "", name: "", current_price: "", annual_return_percent: "" }));
      show({ title: "Activo creado", message: "Ya puedes agregarlo al portafolio.", type: "success" });
      await loadData();
    } catch (error) {
      show({ title: "Error al crear activo", message: getApiErrorMessage(error), type: "error" });
    }
  };

  const handleCreatePosition = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!positionForm.asset || parseMoney(positionForm.quantity) <= 0) return;
    try {
      await createInvestmentPosition(positionForm);
      setPositionForm((current) => ({ ...current, quantity: "", average_purchase_price: "" }));
      show({ title: "Posición registrada", message: "Tu resumen de inversión fue actualizado.", type: "success" });
      await loadData();
    } catch (error) {
      show({ title: "Error al registrar posición", message: getApiErrorMessage(error), type: "error" });
    }
  };

  return (
    <div className="finance-workspace">
      <section className="workspace-header">
        <div>
          <p className="eyebrow">Portafolio</p>
          <h1>Inversiones</h1>
          <p className="page-copy">Registra fondos, ETFs, acciones, renta fija y cuentas de alto rendimiento.</p>
        </div>
        <strong>{formatMoney(summary.market_value)}</strong>
      </section>

      <section className="finance-summary-grid">
        <article className="finance-summary-card"><span>Invertido</span><strong>{formatMoney(summary.invested_amount)}</strong><small>Costo base</small></article>
        <article className="finance-summary-card"><span>Ganancia total</span><strong>{formatMoney(summary.gain_loss)}</strong><small>{summary.gain_loss_percent}%</small></article>
        <article className="finance-summary-card"><span>Día</span><strong>{formatMoney(summary.daily_gain_loss)}</strong><small>Estimado manual</small></article>
        <article className="finance-summary-card"><span>Año</span><strong>{formatMoney(summary.annual_gain_loss)}</strong><small>Proyección manual</small></article>
      </section>

      <section className="workspace-grid">
        <article className="dashboard-panel wide-panel">
          <header><h2>Posiciones</h2></header>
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
          ) : (
            <div className="inline-empty">Agrega tu primera inversión para ver rendimiento y distribución.</div>
          )}
        </article>

        <form className="dashboard-panel form-panel" onSubmit={handleCreateAsset}>
          <header><h2>Nuevo activo</h2></header>
          <label>Símbolo<input value={assetForm.symbol} onChange={(event) => setAssetForm({ ...assetForm, symbol: event.target.value })} placeholder="Ej. SPY" /></label>
          <label>Nombre<input value={assetForm.name} onChange={(event) => setAssetForm({ ...assetForm, name: event.target.value })} placeholder="Ej. ETF S&P 500" /></label>
          <label>Tipo<select value={assetForm.market_asset_type} onChange={(event) => setAssetForm({ ...assetForm, market_asset_type: event.target.value })}>{assetTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}</select></label>
          <label>Precio actual<input type="number" min="0" step="0.0001" value={assetForm.current_price} onChange={(event) => setAssetForm({ ...assetForm, current_price: event.target.value })} placeholder="0.0000" /></label>
          <button
            className="primary-action"
            type="submit"
            disabled={!assetForm.symbol.trim() || !assetForm.name.trim() || !assetForm.market_asset_type}
          >
            Crear activo
          </button>
        </form>

        <form className="dashboard-panel form-panel" onSubmit={handleCreatePosition}>
          <header><h2>Nueva posición</h2></header>
          <label>Activo<select value={positionForm.asset} onChange={(event) => setPositionForm({ ...positionForm, asset: event.target.value })}>{assets.map((asset) => <option key={asset.id} value={asset.id}>{asset.symbol} · {asset.name}</option>)}</select></label>
          <label>Cantidad<input type="number" min="0" step="0.0001" value={positionForm.quantity} onChange={(event) => setPositionForm({ ...positionForm, quantity: event.target.value })} placeholder="0.0000" /></label>
          <label>Precio promedio<input type="number" min="0" step="0.0001" value={positionForm.average_purchase_price} onChange={(event) => setPositionForm({ ...positionForm, average_purchase_price: event.target.value })} placeholder="0.0000" /></label>
          <label>Fecha<input type="date" value={positionForm.date_invested} onChange={(event) => setPositionForm({ ...positionForm, date_invested: event.target.value })} /></label>
          <button
            className="primary-action"
            type="submit"
            disabled={!positionForm.asset || parseMoney(positionForm.quantity) <= 0}
          >
            Agregar posición
          </button>
        </form>
      </section>
    </div>
  );
}

export default Investments;
