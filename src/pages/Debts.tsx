import { type ChangeEvent, type FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import ConfirmDialog from "../components/ConfirmDialog";
import DebtAmortizationPanel from "../components/debts/DebtAmortizationPanel";
import TablerIcon from "../components/TablerIcon";
import { useToast } from "../components/Toast/useToast";
import {
  archiveDebt, confirmDebtDocument, createDebt, createDebtExtraPayment, createDebtPayment,
  discardDebtDocument, getApiErrorMessage, getDebtDocumentCandidates, getDebtInstallments,
  getDebtPaymentAccounts, getDebtPortfolio, getDebtTypes, importDebtContract,
  previewDebtExtraPayment, previewDebtSchedule, simulateMicroLoanPayment, unlockDebtDocument,
  updateDebtPayoffQuote,
  type DebtContractImportResponse, type DebtCreatePayload, type DebtDocumentCandidate,
  type DebtDocumentFields, type DebtExtraPaymentPreviewResponse, type DebtInstallment,
  type DebtListResponse, type DebtMicroLoanSimulationResponse, type DebtSchedulePreviewResponse,
  type DebtType,
} from "../utils/api";
import type { Account } from "../utils/financeApi";

type DebtTab = "schedule" | "simulator" | "plan";
type PaymentMode = "installment" | "extra" | "payoff";
type DebtForm = {
  debt_type: string; name: string; principal_amount: string; annual_interest_rate: string;
  tcea: string; installment_amount: string; total_installments: string; disbursement_date: string;
  first_payment_date: string; insurance_annual_rate: string; fee_amount: string;
  provider_name: string; total_repayment_amount: string; due_date: string; day_count_basis: string;
};
type PaymentForm = { account: string; installment: string; amount: string; payment_date: string; notes: string };

const pad = (value: number) => String(value).padStart(2, "0");
const todayValue = () => { const value = new Date(); return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`; };
const emptyDebtForm = (): DebtForm => ({
  debt_type: "", name: "", principal_amount: "", annual_interest_rate: "", tcea: "",
  installment_amount: "", total_installments: "", disbursement_date: todayValue(),
  first_payment_date: "", insurance_annual_rate: "", fee_amount: "", provider_name: "",
  total_repayment_amount: "", due_date: "", day_count_basis: "360",
});
const emptyPaymentForm = (): PaymentForm => ({ account: "", installment: "", amount: "", payment_date: todayValue(), notes: "" });
const money = (value: string | number | null | undefined, currency = "PEN") =>
  new Intl.NumberFormat("es-PE", { style: "currency", currency }).format(Number(value || 0));
const percent = (value: string | number | null | undefined) =>
  `${new Intl.NumberFormat("es-PE", { maximumFractionDigits: 2 }).format(Number(value || 0))}%`;
const importedMoney = (value: unknown) => value === null || value === undefined || value === ""
  ? "No encontrado"
  : money(value as string | number);
const importedPercent = (value: unknown) => value === null || value === undefined || value === ""
  ? "No encontrada"
  : percent(value as string | number);
const dateLabel = (value: string | null | undefined) => value
  ? new Intl.DateTimeFormat("es-PE", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(`${value}T00:00:00`))
  : "Por confirmar";
const missingFieldLabels: Record<string, string> = {
  principal_amount: "Monto desembolsado", disbursement_date: "Fecha de desembolso",
  first_payment_date: "Primera fecha de pago", total_installments: "Número de cuotas",
  installment_amount: "Monto de cada cuota según el banco",
  institution_name: "Entidad financiera", card_last4: "Últimos 4 dígitos",
  statement_total: "Total facturado", due_date: "Fecha de vencimiento",
  period_start: "Inicio del periodo", period_end: "Fin del periodo",
};
const candidateStatus: Record<DebtDocumentCandidate["status"], string> = {
  locked: "Protegido con contraseña", pending: "Pendiente de revisión", needs_input: "Faltan datos",
  needs_review: "Revisar lectura", confirmed: "Confirmado", discarded: "Descartado",
};
const sanitizeDocumentFields = (source: DebtDocumentFields): DebtDocumentFields => {
  const fields = { ...source };
  (["annual_interest_rate", "tea", "tcea"] as const).forEach((key) => {
    if (fields[key] !== undefined && Number(fields[key]) === 0) fields[key] = "";
  });
  return fields;
};

function Debts() {
  const { show } = useToast();
  const [searchParams] = useSearchParams();
  const [portfolio, setPortfolio] = useState<DebtListResponse | null>(null);
  const [debtTypes, setDebtTypes] = useState<DebtType[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [documents, setDocuments] = useState<DebtDocumentCandidate[]>([]);
  const [selectedDebtId, setSelectedDebtId] = useState("");
  const [installments, setInstallments] = useState<DebtInstallment[]>([]);
  const [activeTab, setActiveTab] = useState<DebtTab>(() => searchParams.get("extra") ? "simulator" : "schedule");
  const [loading, setLoading] = useState(true);
  const [installmentsLoading, setInstallmentsLoading] = useState(false);
  const [documentsOpen, setDocumentsOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [debtForm, setDebtForm] = useState<DebtForm>(emptyDebtForm);
  const [schedulePreview, setSchedulePreview] = useState<DebtSchedulePreviewResponse | null>(null);
  const [tceaCalculatedAutomatically, setTceaCalculatedAutomatically] = useState(false);
  const [creating, setCreating] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [contractFile, setContractFile] = useState<File | null>(null);
  const [contractPassword, setContractPassword] = useState("");
  const [importResult, setImportResult] = useState<DebtContractImportResponse | null>(null);
  const [importing, setImporting] = useState(false);
  const [selectedDocument, setSelectedDocument] = useState<DebtDocumentCandidate | null>(null);
  const [documentFields, setDocumentFields] = useState<DebtDocumentFields>({});
  const [documentPassword, setDocumentPassword] = useState("");
  const [documentFile, setDocumentFile] = useState<File | null>(null);
  const [processingDocument, setProcessingDocument] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("installment");
  const [paymentForm, setPaymentForm] = useState<PaymentForm>(emptyPaymentForm);
  const [paymentPreview, setPaymentPreview] = useState<DebtExtraPaymentPreviewResponse | null>(null);
  const [paying, setPaying] = useState(false);
  const [savingPayoffQuote, setSavingPayoffQuote] = useState(false);
  const [microDays, setMicroDays] = useState(5);
  const [microResult, setMicroResult] = useState<DebtMicroLoanSimulationResponse | null>(null);
  const [microLoading, setMicroLoading] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiving, setArchiving] = useState(false);

  const debts = useMemo(() => portfolio?.results ?? [], [portfolio]);
  const summary = portfolio?.summary;
  const selectedDebt = useMemo(() => debts.find((item) => item.id === selectedDebtId) ?? null, [debts, selectedDebtId]);
  const selectedType = debtTypes.find((item) => item.id === debtForm.debt_type) ?? null;
  const isMicroLoanForm = selectedType?.code === "MICRO_LOAN";
  const pendingDocuments = documents.filter((item) => ["locked", "pending", "needs_input", "needs_review"].includes(item.status));
  const notifyError = useCallback((title: string, error: unknown, fallback: string) =>
    show({ title, message: getApiErrorMessage(error, fallback), type: "error", duration: 6000 }), [show]);

  function openDocument(candidate: DebtDocumentCandidate) {
    setSelectedDocument(candidate); setDocumentFields(sanitizeDocumentFields(candidate.extracted_fields ?? {}));
    setDocumentPassword(""); setDocumentFile(null);
  }

  const refresh = useCallback(async () => {
    const [portfolioResult, typesResult, accountResult, documentResult] = await Promise.all([
      getDebtPortfolio(), getDebtTypes(), getDebtPaymentAccounts(), getDebtDocumentCandidates(),
    ]);
    setPortfolio(portfolioResult); setDebtTypes(typesResult); setAccounts(accountResult); setDocuments(documentResult);
    setSelectedDebtId((current) => {
      const requested = searchParams.get("debt");
      if (requested && portfolioResult.results.some((item) => item.id === requested)) return requested;
      if (current && portfolioResult.results.some((item) => item.id === current)) return current;
      return portfolioResult.results[0]?.id ?? "";
    });
    const requestedDocument = searchParams.get("document");
    if (requestedDocument) { const found = documentResult.find((item) => item.id === requestedDocument); if (found) openDocument(found); }
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void refresh().catch((error) => active && notifyError("No pudimos cargar tus deudas", error, "Inténtalo nuevamente."))
        .finally(() => active && setLoading(false));
    }, 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [notifyError, refresh]);

  useEffect(() => {
    if (!selectedDebtId) return;
    let active = true;
    const timer = window.setTimeout(() => {
      setInstallmentsLoading(true);
      void getDebtInstallments(selectedDebtId).then((result) => active && setInstallments(result))
        .catch((error) => active && notifyError("No pudimos abrir el cronograma", error, "Vuelve a intentarlo."))
        .finally(() => active && setInstallmentsLoading(false));
    }, 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [notifyError, selectedDebtId]);

  const handleDebtField = (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = event.target;
    setDebtForm((current) => ({
      ...current,
      [name]: value,
      ...(tceaCalculatedAutomatically && name !== "tcea" ? { tcea: "" } : {}),
    }));
    if (name === "tcea" || tceaCalculatedAutomatically) setTceaCalculatedAutomatically(false);
    setSchedulePreview(null);
  };
  const handleSchedulePreview = async () => {
    if (!selectedType?.generates_schedule || Number(debtForm.installment_amount) <= 0) return; setPreviewing(true);
    try {
      const result = await previewDebtSchedule({
        principal_amount: debtForm.principal_amount, annual_interest_rate: debtForm.annual_interest_rate || 0,
        tcea: debtForm.tcea || 0,
        installment_amount: debtForm.installment_amount, insurance_annual_rate: debtForm.insurance_annual_rate || 0,
        fee_amount: debtForm.fee_amount || 0, total_installments: debtForm.total_installments,
        disbursement_date: debtForm.disbursement_date, first_payment_date: debtForm.first_payment_date,
        day_count_basis: Number(debtForm.day_count_basis) as 360 | 365,
      });
      setSchedulePreview(result);
      if (!debtForm.tcea && result.tcea) {
        setDebtForm((current) => ({ ...current, tcea: String(result.tcea) }));
        setTceaCalculatedAutomatically(true);
      }
    } catch (error) { notifyError("No pudimos calcular el cronograma", error, "Revisa montos, fechas y número de cuotas."); }
    finally { setPreviewing(false); }
  };
  const handleCreateDebt = async (event: FormEvent) => {
    event.preventDefault(); if (!selectedType) return;
    const payload: DebtCreatePayload = {
      debt_type: debtForm.debt_type, name: debtForm.name, principal_amount: debtForm.principal_amount,
      annual_interest_rate: debtForm.annual_interest_rate || 0, tcea: debtForm.tcea || undefined,
      installment_amount: debtForm.installment_amount || 0, total_installments: debtForm.total_installments || undefined,
      disbursement_date: debtForm.disbursement_date, first_payment_date: debtForm.first_payment_date || null,
      insurance_annual_rate: debtForm.insurance_annual_rate || 0, fee_amount: debtForm.fee_amount || 0,
      day_count_basis: Number(debtForm.day_count_basis),
      generate_schedule: selectedType.generates_schedule, mark_past_installments_paid: true,
    };
    if (isMicroLoanForm) Object.assign(payload, { provider_name: debtForm.provider_name, total_repayment_amount: debtForm.total_repayment_amount || undefined, due_date: debtForm.due_date || null, payment_mode: "SINGLE_PAYMENT" });
    setCreating(true);
    try {
      const result = await createDebt(payload); show({ title: "Deuda registrada", message: result.message, type: "success" });
      setCreateOpen(false); setDebtForm(emptyDebtForm()); setSchedulePreview(null); setTceaCalculatedAutomatically(false); await refresh(); setSelectedDebtId(result.debt.id);
    } catch (error) { notifyError("No pudimos registrar la deuda", error, "Revisa los campos marcados."); }
    finally { setCreating(false); }
  };
  const handleImport = async (event: FormEvent) => {
    event.preventDefault(); if (!contractFile) return; setImporting(true);
    try { setImportResult(await importDebtContract(contractFile, contractPassword)); }
    catch (error) { notifyError("No pudimos leer el documento", error, "Prueba con el Excel del banco o un PDF más nítido."); }
    finally { setImporting(false); }
  };
  const useImportedData = () => {
    if (!importResult) return; const source = importResult.extracted_payload;
    setDebtForm((current) => ({ ...current, debt_type: String(source.debt_type ?? current.debt_type), name: String(source.name ?? current.name),
      principal_amount: String(source.principal_amount ?? current.principal_amount), annual_interest_rate: String(source.annual_interest_rate ?? current.annual_interest_rate),
      tcea: String(source.tcea ?? current.tcea), installment_amount: String(source.installment_amount ?? current.installment_amount),
      total_installments: String(source.total_installments ?? current.total_installments), disbursement_date: String(source.disbursement_date ?? current.disbursement_date),
      first_payment_date: String(source.first_payment_date ?? current.first_payment_date),
      day_count_basis: String(source.day_count_basis ?? current.day_count_basis), }));
    setTceaCalculatedAutomatically(false); setImportOpen(false); setCreateOpen(true);
  };
  const handleConfirmDocument = async () => {
    if (!selectedDocument) return; setProcessingDocument(true);
    try { await confirmDebtDocument(selectedDocument.id, documentFields); show({ title: "Documento confirmado", message: "La información quedó vinculada a tus finanzas.", type: "success" }); setSelectedDocument(null); await refresh(); }
    catch (error) { notifyError("No pudimos confirmar el documento", error, "Revisa los datos resaltados."); }
    finally { setProcessingDocument(false); }
  };
  const handleUnlockDocument = async () => {
    if (!selectedDocument || !documentPassword) return; setProcessingDocument(true);
    try { const result = await unlockDebtDocument(selectedDocument.id, documentPassword, documentFile); setSelectedDocument(result); setDocumentFields(result.extracted_fields ?? {}); await refresh(); }
    catch (error) { notifyError("No pudimos abrir el documento", error, "Verifica la contraseña o vuelve a adjuntar el archivo."); }
    finally { setProcessingDocument(false); }
  };
  const handleDiscardDocument = async () => {
    if (!selectedDocument) return; setProcessingDocument(true);
    try { await discardDebtDocument(selectedDocument.id); setSelectedDocument(null); await refresh(); }
    catch (error) { notifyError("No pudimos descartar el documento", error, "Inténtalo nuevamente."); }
    finally { setProcessingDocument(false); }
  };
  const closePayment = () => { setPaymentOpen(false); setPaymentForm(emptyPaymentForm()); setPaymentPreview(null); };
  const openPayment = (mode: PaymentMode) => {
    setPaymentMode(mode);
    setPaymentForm({
      ...emptyPaymentForm(),
      amount: mode === "payoff" ? String(selectedDebt?.payoff_quote_amount ?? "") : "",
      payment_date: mode === "payoff" ? String(selectedDebt?.payoff_quote_date ?? todayValue()) : todayValue(),
    });
    setPaymentPreview(null);
    setPaymentOpen(true);
  };
  const handlePayoffQuote = async () => {
    if (!selectedDebt || !paymentForm.amount || !paymentForm.payment_date) return;
    setSavingPayoffQuote(true);
    try {
      const result = await updateDebtPayoffQuote(selectedDebt.id, {
        amount: paymentForm.amount,
        quote_date: paymentForm.payment_date,
      });
      show({ title: "Monto oficial actualizado", message: result.message, type: "success" });
      await refresh();
    } catch (error) {
      notifyError("No pudimos actualizar la cancelación", error, "Revisa el monto y la fecha informados por el banco.");
    } finally { setSavingPayoffQuote(false); }
  };
  const handleExtraPreview = async () => {
    if (!selectedDebt || !paymentForm.account || !paymentForm.amount) return;
    try { setPaymentPreview(await previewDebtExtraPayment(selectedDebt.id, { account: paymentForm.account, amount: paymentForm.amount, payment_date: paymentForm.payment_date })); }
    catch (error) { notifyError("No pudimos calcular el prepago", error, "Verifica el monto y la cuenta elegida."); }
  };
  const handlePayment = async (event: FormEvent) => {
    event.preventDefault(); if (!selectedDebt) return; setPaying(true);
    try {
      if (paymentMode === "extra") await createDebtExtraPayment(selectedDebt.id, { account: paymentForm.account, amount: paymentForm.amount, payment_date: paymentForm.payment_date, notes: paymentForm.notes });
      else await createDebtPayment(selectedDebt.id, { account: paymentForm.account, installment: paymentMode === "installment" ? paymentForm.installment : null,
        amount: paymentMode === "payoff" ? selectedDebt.financial_summary.payoff_amount : paymentForm.amount,
        payment_date: paymentForm.payment_date, payoff: paymentMode === "payoff", notes: paymentForm.notes });
      show({ title: paymentMode === "payoff" ? "Deuda cancelada" : "Pago registrado", message: "El saldo y el cronograma fueron actualizados.", type: "success" });
      closePayment(); await refresh(); setInstallments(await getDebtInstallments(selectedDebt.id));
    } catch (error) { notifyError("No pudimos registrar el pago", error, "Tu saldo no fue modificado."); }
    finally { setPaying(false); }
  };
  const handleArchive = async () => {
    if (!selectedDebt) return;
    setArchiving(true);
    try { await archiveDebt(selectedDebt.id); setArchiveOpen(false); show({ title: "Deuda archivada", message: "El historial contable se conserva.", type: "success" }); await refresh(); }
    catch (error) { notifyError("No pudimos archivar la deuda", error, "Inténtalo nuevamente."); }
    finally { setArchiving(false); }
  };
  const simulateMicroLoan = async () => {
    if (!selectedDebt) return; setMicroLoading(true);
    try { setMicroResult(await simulateMicroLoanPayment(selectedDebt.id, { late_days: microDays })); }
    catch (error) { notifyError("No pudimos calcular el costo", error, "Inténtalo nuevamente."); }
    finally { setMicroLoading(false); }
  };

  if (loading) return <div className="redito-debts debt-page-loading"><span className="loading-spinner" /><p>Ordenando tus deudas…</p></div>;

  return <main className="redito-debts">
    <header className="debt-page-hero"><div><span className="eyebrow">Centro de deudas</span><h1>Entiende cuánto debes y cómo pagar menos intereses</h1><p>Reúne contratos, cronogramas y tarjetas en un solo lugar para tomar decisiones con información verificable.</p></div><div className="debt-hero-actions"><button type="button" className="secondary-button" onClick={() => setImportOpen(true)}><TablerIcon name="file-upload" size={18} /> Leer documento</button><button type="button" className="primary-button" onClick={() => setCreateOpen(true)}><TablerIcon name="plus" size={18} /> Registrar deuda</button></div></header>

    {pendingDocuments.length ? <section className="debt-review-banner"><button type="button" onClick={() => setDocumentsOpen((value) => !value)} aria-expanded={documentsOpen}><span><TablerIcon name="file-alert" size={22} /><strong>{pendingDocuments.length} documento{pendingDocuments.length === 1 ? " necesita" : "s necesitan"} revisión</strong></span><small>Confirma los datos antes de incluirlos en saldos y recomendaciones.</small><TablerIcon name={documentsOpen ? "chevron-up" : "chevron-down"} size={20} /></button>{documentsOpen ? <div className="debt-document-list">{pendingDocuments.map((document) => <button key={document.id} type="button" onClick={() => openDocument(document)}><span className="document-icon"><TablerIcon name={document.encrypted ? "lock" : "file-text"} size={20} /></span><span><strong>{document.institution_name || "Entidad por confirmar"}</strong><small>{document.filename}</small></span><span className={`document-status ${document.status}`}>{candidateStatus[document.status]}</span></button>)}</div> : null}</section> : null}

    {summary && summary.active_debts > 1 ? <section className="debt-portfolio-summary" aria-label="Resumen de todas tus deudas"><article><span>Deuda total</span><strong>{money(summary.active_balance, summary.currency)}</strong><small>{summary.active_debts} deudas activas</small></article><article><span>Pagos en los próximos 30 días</span><strong>{money(summary.upcoming_30d, summary.currency)}</strong><small>Sumando todas tus cuotas</small></article><article className={summary.overdue_installments ? "risk" : "healthy"}><span>Cuotas vencidas</span><strong>{summary.overdue_installments}</strong><small>{summary.overdue_installments ? "Requieren atención" : "Estás al día"}</small></article><article><span>Capital amortizado en total</span><strong>{money(summary.capital_amortized, summary.currency)}</strong><small>{percent(summary.progress_percent)} de tus préstamos</small></article></section> : null}
    {!summary?.data_complete ? <div className="debt-data-warning"><TablerIcon name="alert-triangle" size={20} /><div><strong>Resumen aún incompleto</strong><p>Hay documentos por confirmar. No los incluiremos en recomendaciones hasta que revises sus datos.</p></div></div> : null}

    {!debts.length ? <section className="debt-empty-start"><div className="empty-icon"><TablerIcon name="receipt" size={32} /></div><h2>Aún no tienes deudas registradas</h2><p>Empieza leyendo un contrato o registra los datos principales. Podrás ver el costo real y simular prepagos.</p><div><button type="button" className="primary-button" onClick={() => setImportOpen(true)}>Leer mi contrato</button><button type="button" className="secondary-button" onClick={() => setCreateOpen(true)}>Ingresar manualmente</button></div></section> :
      <div className="debt-workspace"><aside className="debt-list-panel"><header><div><span>Mis deudas</span><strong>{debts.length}</strong></div><small>Selecciona una para ver su detalle</small></header><div className="debt-list-v2">{debts.map((debt) => <button key={debt.id} type="button" className={debt.id === selectedDebtId ? "active" : ""} onClick={() => { setSelectedDebtId(debt.id); setActiveTab("schedule"); setMicroResult(null); }}><span className="debt-list-icon"><TablerIcon name={debt.debt_type_code === "CREDIT_CARD" ? "credit-card" : "building-bank"} size={21} /></span><span className="debt-list-copy"><strong>{debt.name}</strong><small>{debt.debt_type_name}</small><i><b style={{ width: `${debt.financial_summary.progress_percent}%` }} /></i></span><span className="debt-list-money"><strong>{money(debt.current_balance)}</strong><small>pendiente</small></span></button>)}</div></aside>
      {selectedDebt ? <section className="debt-detail-panel"><header className="debt-detail-header"><div><span className="eyebrow">{selectedDebt.debt_type_name}</span><h2>{selectedDebt.name}</h2><p>Actualizado {dateLabel(selectedDebt.updated_at.slice(0, 10))}</p></div><div className="debt-detail-actions"><button type="button" className="primary-button" onClick={() => openPayment("installment")}>Registrar pago</button><button type="button" className="icon-button" aria-label="Archivar deuda" onClick={() => setArchiveOpen(true)}><TablerIcon name="archive" size={19} /></button></div></header>
      <section className="debt-capital-overview" aria-label="Estado del préstamo seleccionado">
        <article className="debt-capital-card">
          <header>
            <div className="debt-capital-main"><span>Capital pendiente por pagar</span><strong>{money(selectedDebt.financial_summary.current_balance)}</strong></div>
            <div className="debt-capital-paid"><span>Ya amortizaste</span><strong>{money(selectedDebt.financial_summary.capital_amortized)}</strong></div>
          </header>
          <div className="debt-capital-progress" role="progressbar" aria-label="Porcentaje de capital amortizado" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Number(selectedDebt.financial_summary.progress_percent)}><i style={{ width: `${selectedDebt.financial_summary.progress_percent}%` }} /></div>
          <footer><span>Capital original: <strong>{money(selectedDebt.financial_summary.principal)}</strong></span><b>{percent(selectedDebt.financial_summary.progress_percent)} pagado</b></footer>
        </article>
        <article className="debt-next-payment-card">
          <div className="debt-next-payment-heading"><span className="debt-next-payment-icon"><TablerIcon name="calendar-dollar" size={22} /></span><div><span>Próxima cuota</span><strong>{selectedDebt.financial_summary.next_payment_date ? money(selectedDebt.financial_summary.next_payment) : "Sin cuotas pendientes"}</strong><p>{selectedDebt.financial_summary.next_payment_date ? `Vence el ${dateLabel(selectedDebt.financial_summary.next_payment_date)}` : "Tu cronograma está al día"}</p></div></div>
          <dl><div><dt>Cuotas pagadas</dt><dd>{selectedDebt.paid_installments_count} de {selectedDebt.installments_count || selectedDebt.total_installments}</dd></div><div><dt>Costo anual (TCEA)</dt><dd>{selectedDebt.tcea ? percent(selectedDebt.tcea) : "Por confirmar"}</dd></div></dl>
          <section className="debt-payoff-summary" aria-label="Cancelación total de la deuda">
            <div className="debt-payoff-title-row">
              <span>Monto para cancelar hoy</span>
              <span className="debt-payoff-help">
                <button type="button" className="debt-payoff-help-trigger" aria-label="¿Qué significa monto para cancelar hoy?" aria-describedby={`payoff-help-${selectedDebt.id}`}>
                  <TablerIcon name="help-circle" size={17} />
                </button>
                <span id={`payoff-help-${selectedDebt.id}`} className="debt-payoff-tooltip" role="tooltip">
                  <strong>¿Qué significa monto de cancelación?</strong>
                  <span>Es el total que necesitas pagar para liquidar la deuda. Puede aumentar cada día por los intereses que se van acumulando.</span>
                </span>
              </span>
            </div>
            <strong className="debt-payoff-amount">{money(selectedDebt.financial_summary.payoff_amount)}</strong>
            <small>{selectedDebt.financial_summary.payoff_breakdown.source.startsWith("bank_quote")
              ? `Calculado desde el monto informado por el banco el ${dateLabel(selectedDebt.financial_summary.payoff_breakdown.quote_date)}.`
              : `Estimación desde el ${dateLabel(selectedDebt.financial_summary.payoff_breakdown.reference_date)}; confirma el monto con el banco.`}</small>
            <dl className="debt-payoff-costs">
              <div><dt>Interés acumulado desde esa fecha</dt><dd>{money(selectedDebt.financial_summary.payoff_breakdown.accrued_since_reference)}</dd></div>
              <div><dt>Interés aproximado que suma por día</dt><dd>{money(selectedDebt.financial_summary.payoff_breakdown.daily_cost)}</dd></div>
            </dl>
          </section>
          <button type="button" className="debt-payoff-link" onClick={() => openPayment("payoff")}>Revisar o actualizar cancelación <TablerIcon name="chevron-right" size={17} /></button>
        </article>
      </section>
      {selectedDebt.credit_card_summary ? <section className="credit-card-truth-card"><header><div><span>Estado de cuenta</span><h3>Deuda facturada y compras recientes</h3></div><span className="status-chip">{selectedDebt.credit_card_summary.status || "En revisión"}</span></header><div><article><span>Total del estado</span><strong>{money(selectedDebt.credit_card_summary.statement_total)}</strong></article><article><span>Pago mínimo</span><strong>{money(selectedDebt.credit_card_summary.minimum_payment)}</strong></article><article><span>Consumos no facturados</span><strong>{money(selectedDebt.credit_card_summary.unbilled_debt)}</strong></article><article><span>Deuda total</span><strong>{money(selectedDebt.credit_card_summary.total_debt)}</strong></article></div><p>El pago mínimo evita la mora, pero normalmente prolonga la deuda. Usa el simulador para comparar un pago mayor.</p></section> : null}
      <nav className="debt-tabs" aria-label="Detalle de deuda"><button type="button" className={activeTab === "schedule" ? "active" : ""} onClick={() => setActiveTab("schedule")}>Cronograma</button><button type="button" className={activeTab === "simulator" ? "active" : ""} onClick={() => setActiveTab("simulator")}>Simular amortización</button><button type="button" className={activeTab === "plan" ? "active" : ""} onClick={() => setActiveTab("plan")}>Mi plan</button></nav>
      {activeTab === "schedule" ? <section className="debt-tab-content"><header className="debt-section-heading"><div><h3>{selectedDebt.costs_estimated ? "Tu cronograma estimado" : "Tu cronograma"}</h3><p>{selectedDebt.costs_estimated ? "Distribuimos el costo conocido de tus cuotas. Confirma la TEA, el seguro y las comisiones cuando tengas el contrato." : "Separa capital, interés, seguro y comisiones para que sepas qué estás pagando."}</p></div><button type="button" className="secondary-button" onClick={() => openPayment("extra")}>Hacer prepago</button></header>{installmentsLoading ? <div className="debt-empty-state">Cargando cronograma…</div> : installments.length ? <div className="debt-table-wrap"><table className="debt-schedule-v2"><thead><tr><th>Cuota</th><th>Vence</th><th>Capital</th><th>{selectedDebt.costs_estimated ? "Costo estimado" : "Interés"}</th><th>{selectedDebt.costs_estimated ? "Cargos informados" : "Seguro y cargos"}</th><th>Total</th><th>Pendiente</th><th>Estado</th></tr></thead><tbody>{installments.map((item) => <tr key={item.id} className={item.payment_status}><td>#{item.installment_number}</td><td>{dateLabel(item.due_date)}</td><td>{money(item.principal_component)}</td><td>{money(item.interest_component)}</td><td><span>{money(item.insurance_amount)}</span><small>Comisión: {money(item.fees_amount)}</small></td><td><strong>{money(item.total_payment)}</strong></td><td>{money(item.remaining_amount)}</td><td><span className={`payment-status ${item.payment_status}`}>{item.payment_status === "paid" ? "Pagada" : item.payment_status === "overdue" ? "Vencida" : "Pendiente"}</span></td></tr>)}</tbody><tfoot><tr><td colSpan={2}>Total del cronograma</td><td>{money(selectedDebt.schedule_summary.principal)}</td><td>{money(selectedDebt.schedule_summary.interest)}</td><td><span>{money(selectedDebt.schedule_summary.insurance)}</span><small>Comisión: {money(selectedDebt.schedule_summary.fees)}</small></td><td>{money(selectedDebt.schedule_summary.total)}</td><td colSpan={2}>Pagado: {money(selectedDebt.schedule_summary.paid)}</td></tr></tfoot></table></div> : <div className="debt-empty-state"><TablerIcon name="calendar-off" size={28} /><h3>Esta deuda no tiene cronograma</h3><p>Puedes registrar pagos o completar los datos del contrato.</p></div>}</section> : null}
      {activeTab === "simulator" ? <section className="debt-tab-content">{selectedDebt.debt_type_code === "MICRO_LOAN" ? <div className="micro-loan-simulator"><header><span className="eyebrow">Costo de atraso</span><h3>¿Cuánto aumenta si no pagas a tiempo?</h3><p>El servidor aplica la política de mora registrada para este préstamo.</p></header><label>Días de atraso a evaluar<input type="number" min="0" max="365" value={microDays} onChange={(event) => setMicroDays(Number(event.target.value))} /></label><button type="button" className="primary-button" onClick={simulateMicroLoan} disabled={microLoading}>{microLoading ? "Calculando…" : "Calcular costo"}</button>{microResult ? <div className="micro-result-grid"><article><span>Si pagas al vencimiento</span><strong>{money(microResult.amount_if_paid_on_due_date)}</strong></article><article className="risk"><span>Si pagas con atraso</span><strong>{money(microResult.amount_if_paid_late)}</strong></article><article><span>Costo adicional</span><strong>{money(microResult.cost_additional_for_delay)}</strong></article><p>{microResult.recommendation}</p></div> : null}</div> : <DebtAmortizationPanel debt={selectedDebt} initialExtra={searchParams.get("extra") ?? ""} />}</section> : null}
      {activeTab === "plan" ? <section className="debt-tab-content debt-action-plan"><header><span className="eyebrow">Plan práctico</span><h3>Convierte la deuda en acciones mensuales</h3><p>El presupuesto protege tus gastos esenciales; el simulador te muestra si conviene reducir plazo o cuota.</p></header><ol><li><span>1</span><div><strong>Protege tu próxima cuota</strong><p>Separa {money(selectedDebt.financial_summary.next_payment)} antes del {dateLabel(selectedDebt.financial_summary.next_payment_date)}.</p></div></li><li><span>2</span><div><strong>Completa la información</strong><p>{summary?.data_complete ? "No hay documentos pendientes que afecten este resumen." : "Revisa los documentos pendientes antes de usar todo tu disponible."}</p></div></li><li><span>3</span><div><strong>Compara un prepago</strong><p>Simula primero. Reducir plazo suele ahorrar más interés; reducir cuota puede darte más aire mensual.</p><button type="button" onClick={() => setActiveTab("simulator")}>Abrir simulador</button></div></li><li><span>4</span><div><strong>Conéctalo con tu presupuesto</strong><p>Define cuánto puedes destinar sin tocar gastos esenciales ni tu fondo de emergencia.</p><Link to="/monthly-budget">Ir a Presupuesto</Link></div></li></ol><div className="debt-plan-note"><TablerIcon name="info-circle" size={20} /><p>Rédito muestra estimaciones con tus datos. Para cancelar una deuda, solicita siempre una cotización oficial a la entidad.</p></div></section> : null}
      </section> : null}</div>}

    {createOpen ? <CreateDebtModal debtTypes={debtTypes} form={debtForm} selectedType={selectedType} isMicro={isMicroLoanForm} preview={schedulePreview} previewing={previewing} creating={creating} tceaCalculatedAutomatically={tceaCalculatedAutomatically} onChange={handleDebtField} onPreview={handleSchedulePreview} onSubmit={handleCreateDebt} onClose={() => setCreateOpen(false)} /> : null}
    {importOpen ? <ImportDebtModal file={contractFile} password={contractPassword} result={importResult} importing={importing} onFile={(file) => { setContractFile(file); setImportResult(null); }} onPassword={setContractPassword} onSubmit={handleImport} onUse={useImportedData} onClose={() => setImportOpen(false)} /> : null}
    {selectedDocument ? <DocumentReviewModal candidate={selectedDocument} fields={documentFields} password={documentPassword} processing={processingDocument} onFields={setDocumentFields} onPassword={setDocumentPassword} onFile={setDocumentFile} onUnlock={handleUnlockDocument} onConfirm={handleConfirmDocument} onDiscard={handleDiscardDocument} onClose={() => setSelectedDocument(null)} /> : null}
    {paymentOpen && selectedDebt ? <PaymentModal debt={selectedDebt} mode={paymentMode} form={paymentForm} accounts={accounts} installments={installments} preview={paymentPreview} paying={paying} savingQuote={savingPayoffQuote} onForm={setPaymentForm} onPreview={handleExtraPreview} onSaveQuote={handlePayoffQuote} onSubmit={handlePayment} onClose={closePayment} /> : null}
    <ConfirmDialog
      busyLabel="Archivando…"
      cancelLabel="Mantener deuda"
      confirmLabel="Archivar deuda"
      description={selectedDebt ? <>Vas a archivar <strong>{selectedDebt.name}</strong>. Dejará de aparecer entre tus deudas activas.</> : "Esta deuda dejará de aparecer entre tus deudas activas."}
      icon="archive"
      isBusy={archiving}
      isOpen={archiveOpen && Boolean(selectedDebt)}
      note="Tus pagos, movimientos y cronograma se conservarán en el historial financiero."
      onCancel={() => setArchiveOpen(false)}
      onConfirm={handleArchive}
      title="¿Archivar esta deuda?"
      tone="warning"
    />
  </main>;
}

type CreateModalProps = { debtTypes: DebtType[]; form: DebtForm; selectedType: DebtType | null; isMicro: boolean; preview: DebtSchedulePreviewResponse | null; previewing: boolean; creating: boolean; tceaCalculatedAutomatically: boolean; onChange: (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void; onPreview: () => void; onSubmit: (event: FormEvent) => void; onClose: () => void };
function CreateDebtModal({ debtTypes, form, selectedType, isMicro, preview, previewing, creating, tceaCalculatedAutomatically, onChange, onPreview, onSubmit, onClose }: CreateModalProps) {
  const requiresPreview = Boolean(selectedType?.generates_schedule && !isMicro);
  const hasBankInstallment = Number(form.installment_amount) > 0;
  return <div className="modal-overlay"><div className="modal-card debt-form-modal" role="dialog" aria-modal="true"><header><div><span className="eyebrow">Nueva deuda</span><h2>Registra lo que aparece en tu contrato</h2><p>Con los datos básicos podemos estimar el costo y mostrarte las cuotas antes de guardar.</p></div><button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar"><TablerIcon name="x" size={20} /></button></header><form onSubmit={onSubmit}><div className="form-grid"><label>Tipo de deuda<select name="debt_type" value={form.debt_type} onChange={onChange} required><option value="">Selecciona una opción</option>{debtTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}</select></label><label>Nombre para reconocerla<input name="name" value={form.name} onChange={onChange} placeholder="Ej. Préstamo personal BCP" required /></label><label>Capital recibido<input name="principal_amount" type="number" min="0.01" step="0.01" value={form.principal_amount} onChange={onChange} required /></label><label>Fecha de desembolso<input name="disbursement_date" type="date" value={form.disbursement_date} onChange={onChange} required /></label>{isMicro ? <><label>Proveedor<input name="provider_name" value={form.provider_name} onChange={onChange} /></label><label>Total acordado a pagar<input name="total_repayment_amount" type="number" min="0" step="0.01" value={form.total_repayment_amount} onChange={onChange} /></label><label>Fecha de vencimiento<input name="due_date" type="date" value={form.due_date} onChange={onChange} required /></label></> : selectedType?.generates_schedule ? <><label>Primera fecha de pago<input name="first_payment_date" type="date" value={form.first_payment_date} onChange={onChange} required /></label><label>Cantidad total de cuotas<input name="total_installments" type="number" min="1" value={form.total_installments} onChange={onChange} required /></label><label>Monto de cada cuota según el banco<input name="installment_amount" type="number" min="0.01" step="0.01" value={form.installment_amount} onChange={onChange} placeholder="Ej. 205.56" required /><small>Es necesario para calcular el costo real aproximado y construir tu cronograma.</small></label></> : null}</div><details className="advanced-fields"><summary>Datos del contrato y cálculo automático</summary><div className="form-grid"><label>TEA (%) <small>(interés del banco)</small><input name="annual_interest_rate" type="number" min="0" step="0.0001" value={form.annual_interest_rate} onChange={onChange} placeholder="Si aparece en el contrato" /><small>Solo se completa si el banco o el documento informa la tasa.</small></label><label>TCEA (%) <small>(costo total)</small><input name="tcea" type="number" min="0" step="0.0001" value={form.tcea} onChange={onChange} placeholder="Se calculará automáticamente" /><small>{tceaCalculatedAutomatically ? "Calculada automáticamente con el capital, las fechas y las cuotas." : "La calcularemos si no aparece en tu contrato."}</small></label><label>Seguro anual (%)<input name="insurance_annual_rate" type="number" min="0" step="0.0001" value={form.insurance_annual_rate} onChange={onChange} placeholder="Si aparece en el contrato" /><small>No se asumirá que es cero si el banco no lo informa.</small></label><label>Comisión por cuota<input name="fee_amount" type="number" min="0" step="0.01" value={form.fee_amount} onChange={onChange} placeholder="Si aparece en el contrato" /><small>No se inventarán comisiones que no estén informadas.</small></label><label>Base de días del contrato<select name="day_count_basis" value={form.day_count_basis} onChange={onChange}><option value="360">360 días (la más habitual)</option><option value="365">365 días</option></select><small>Si el contrato no lo indica, usaremos 360 días.</small></label></div><p className="advanced-data-note"><TablerIcon name="info-circle" size={17} /> La cuota permite calcular la TCEA, pero no separar con precisión cuánto corresponde a TEA, seguro y comisión. Esos datos se completan únicamente desde el contrato.</p></details>{requiresPreview ? <section className={`schedule-preview-box ${preview ? "has-result" : ""}`}><div className="schedule-preview-action"><span className="schedule-preview-icon"><TablerIcon name="table" size={22} /></span><div><strong>Revisa tus cuotas antes de guardar</strong><small>{hasBankInstallment ? "Calcularemos fechas, capital, costos y saldo pendiente." : "Ingresa primero el monto de la cuota que indica el banco."}</small></div><button type="button" onClick={onPreview} disabled={previewing || !hasBankInstallment}>{previewing ? "Calculando…" : !hasBankInstallment ? "Falta la cuota" : preview ? "Volver a calcular" : "Calcular cronograma"}</button></div>{preview ? <div className="schedule-preview-result"><div className={`schedule-preview-status ${preview.costs_estimated ? "estimated" : "verified"}`}><TablerIcon name={preview.costs_estimated ? "info-circle" : "circle-check"} size={19} /><p><strong>{preview.costs_estimated ? "Cronograma estimado" : "Cronograma calculado"}</strong>{preview.calculation_message}</p></div><div className="schedule-preview-metrics"><span>Cuota mensual<strong>{money(preview.installment_amount)}</strong></span><span>Total a pagar<strong>{money(preview.total_to_pay)}</strong></span><span>Costo del crédito<strong>{money(preview.finance_cost)}</strong></span><span>TCEA {preview.costs_estimated ? "estimada" : "calculada"}<strong>{percent(preview.tcea)}</strong></span></div><details className="schedule-preview-installments" open><summary>Ver las {preview.installments.length} cuotas</summary><div><table><thead><tr><th>Cuota</th><th>Vence</th><th>Capital</th><th>{preview.costs_estimated ? "Costo estimado" : "Interés"}</th><th>Total</th><th>Saldo</th></tr></thead><tbody>{preview.installments.map((item) => <tr key={item.installment_number}><td>#{item.installment_number}</td><td>{dateLabel(item.due_date)}</td><td>{money(item.principal_component)}</td><td>{money(item.cost_component)}</td><td>{money(item.total_payment)}</td><td>{money(item.ending_balance)}</td></tr>)}</tbody></table></div></details><small className="schedule-preview-basis">Cálculo realizado por el servidor con base de {preview.day_count_basis} días.</small></div> : null}</section> : null}<footer><button type="button" className="secondary-button" onClick={onClose}>Cancelar</button><button type="submit" className="primary-button" disabled={creating || (requiresPreview && !preview)}>{creating ? "Guardando…" : requiresPreview && !preview ? "Primero revisa el cronograma" : "Guardar deuda"}</button></footer></form></div></div>;
}

type ImportProps = { file: File | null; password: string; result: DebtContractImportResponse | null; importing: boolean; onFile: (file: File | null) => void; onPassword: (value: string) => void; onSubmit: (event: FormEvent) => void; onUse: () => void; onClose: () => void };
function ImportDebtModal({ file, password, result, importing, onFile, onPassword, onSubmit, onUse, onClose }: ImportProps) {
  return <div className="modal-overlay"><div className="modal-card debt-import-modal" role="dialog" aria-modal="true"><header><div><span className="eyebrow">Lectura asistida</span><h2>Lee tu contrato o cronograma</h2><p>PDF o Excel. Siempre podrás revisar y corregir la lectura antes de guardarla.</p></div><button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar"><TablerIcon name="x" size={20} /></button></header><form onSubmit={onSubmit}><label className="file-drop"><TablerIcon name="file-upload" size={28} /><strong>{file?.name || "Selecciona un documento"}</strong><small>PDF, XLS o XLSX</small><input type="file" accept=".pdf,.xls,.xlsx" onChange={(event) => onFile(event.target.files?.[0] ?? null)} /></label><label>Contraseña del PDF <small>(solo si está protegido)</small><input type="password" value={password} onChange={(event) => onPassword(event.target.value)} /></label><button type="submit" className="primary-button" disabled={!file || importing}>{importing ? "Leyendo documento…" : "Analizar documento"}</button></form>{result ? <section className="document-read-result"><div className="confidence-line"><span>Confianza de lectura</span><strong>{percent(Number(result.confidence) * 100)}</strong></div><h3>{result.extracted_payload.name ? String(result.extracted_payload.name) : "Deuda detectada"}</h3><div className="document-detected-values"><span>Capital recibido<strong>{importedMoney(result.extracted_payload.principal_amount)}</strong></span><span>Cuota bancaria<strong>{importedMoney(result.extracted_payload.installment_amount)}</strong></span><span>Número de cuotas<strong>{String(result.extracted_payload.total_installments || "Por confirmar")}</strong></span><span>TEA del contrato<strong>{importedPercent(result.extracted_payload.annual_interest_rate)}</strong></span><span>TCEA del contrato<strong>{importedPercent(result.extracted_payload.tcea)}</strong></span><span>Primera fecha de pago<strong>{dateLabel(result.extracted_payload.first_payment_date as string)}</strong></span></div>{result.missing_fields.length ? <div className="document-missing"><strong>Completa antes de guardar:</strong><ul>{result.missing_fields.map((field) => <li key={field}>{missingFieldLabels[field] || "Dato pendiente"}</li>)}</ul></div> : <div className="document-complete"><TablerIcon name="circle-check" size={18} /><span>Lectura completa. Revisa los valores antes de continuar.</span></div>}{result.warnings.length ? <ul className="document-warnings">{result.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul> : null}<button type="button" className="primary-button" onClick={onUse}>Revisar estos datos</button></section> : null}</div></div>;
}

type DocumentProps = { candidate: DebtDocumentCandidate; fields: DebtDocumentFields; password: string; processing: boolean; onFields: (fields: DebtDocumentFields) => void; onPassword: (value: string) => void; onFile: (file: File | null) => void; onUnlock: () => void; onConfirm: () => void; onDiscard: () => void; onClose: () => void };
function DocumentReviewModal({ candidate, fields, password, processing, onFields, onPassword, onFile, onUnlock, onConfirm, onDiscard, onClose }: DocumentProps) {
  const card = candidate.document_type === "credit_card_statement" || candidate.document_type === "credit_card";
  const required = card
    ? ["institution_name", "card_last4", "statement_total", "period_start", "period_end", "due_date"]
    : ["name", "principal_amount", "disbursement_date", "first_payment_date", "total_installments", "installment_amount"];
  const missing = required.filter((field) => {
    const value = fields[field as keyof DebtDocumentFields];
    if (value === null || value === undefined || String(value).trim() === "") return true;
    if (["principal_amount", "statement_total", "total_installments", "installment_amount"].includes(field)) return Number(value) <= 0;
    if (field === "card_last4") return !/^\d{4}$/.test(String(value));
    return false;
  });
  const uncertain = Number(candidate.confidence) < 0.75
    || ["unknown", "not_financial"].includes(fields._classification ?? "");

  return <div className="modal-overlay"><div className="modal-card document-review-modal" role="dialog" aria-modal="true">
    <header><div><span className="eyebrow">Revisión obligatoria</span><h2>{candidate.institution_name || "Documento por revisar"}</h2><p>{candidate.filename}</p></div><button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar"><TablerIcon name="x" size={20} /></button></header>
    {candidate.status === "locked" ? <div className="locked-document"><TablerIcon name="lock" size={30} /><h3>Este documento está protegido</h3><p>La contraseña se usa solo para abrir el archivo y no se muestra en mensajes.</p><label>Contraseña<input type="password" value={password} onChange={(event) => onPassword(event.target.value)} /></label><label>Volver a adjuntar archivo <small>(si fue recibido por correo)</small><input type="file" accept=".pdf" onChange={(event) => onFile(event.target.files?.[0] ?? null)} /></label><button type="button" className="primary-button" disabled={!password || processing} onClick={onUnlock}>{processing ? "Abriendo…" : "Abrir y leer"}</button></div> : <>
      <div className="document-review-intro"><span className={`confidence-badge ${uncertain ? "warning" : ""}`}>Confianza {percent(Number(candidate.confidence) * 100)}</span><p>{uncertain ? "No pudimos verificar con suficiente seguridad que sea una deuda. Revisa el archivo y descártalo si no corresponde." : "Compara estos datos con el documento. No confirmes importes que no reconozcas."}</p></div>
      <div className="form-grid">{card ? <>
        <label>Entidad financiera<input value={fields.institution_name ?? ""} onChange={(event) => onFields({ ...fields, institution_name: event.target.value })} /></label>
        <label>Últimos 4 dígitos<input inputMode="numeric" maxLength={4} value={fields.card_last4 ?? ""} onChange={(event) => onFields({ ...fields, card_last4: event.target.value.replace(/\D/g, "").slice(0, 4) })} /></label>
        <label>Total facturado<input type="number" min="0.01" step="0.01" value={fields.statement_total ?? ""} onChange={(event) => onFields({ ...fields, statement_total: event.target.value })} /></label>
        <label>Pago mínimo <small>(si aparece)</small><input type="number" min="0" step="0.01" value={fields.minimum_payment ?? ""} onChange={(event) => onFields({ ...fields, minimum_payment: event.target.value })} /></label>
        <label>Inicio del periodo<input type="date" value={fields.period_start ?? ""} onChange={(event) => onFields({ ...fields, period_start: event.target.value })} /></label>
        <label>Cierre del periodo<input type="date" value={fields.period_end ?? ""} onChange={(event) => onFields({ ...fields, period_end: event.target.value })} /></label>
        <label>Fecha de vencimiento<input type="date" value={fields.due_date ?? ""} onChange={(event) => onFields({ ...fields, due_date: event.target.value })} /></label>
        <label>TCEA (%) <small>(solo si aparece)</small><input type="number" min="0" step="0.0001" value={fields.tcea ?? ""} onChange={(event) => onFields({ ...fields, tcea: event.target.value })} /></label>
      </> : <>
        <label>Nombre de la deuda<input value={fields.name ?? ""} onChange={(event) => onFields({ ...fields, name: event.target.value })} /></label>
        <label>Capital recibido<input type="number" min="0.01" step="0.01" value={fields.principal_amount ?? ""} onChange={(event) => onFields({ ...fields, principal_amount: event.target.value })} /></label>
        <label>Fecha de desembolso<input type="date" value={fields.disbursement_date ?? ""} onChange={(event) => onFields({ ...fields, disbursement_date: event.target.value })} /></label>
        <label>Primera fecha de pago<input type="date" value={fields.first_payment_date ?? ""} onChange={(event) => onFields({ ...fields, first_payment_date: event.target.value })} /></label>
        <label>Cantidad total de cuotas<input type="number" min="1" value={fields.total_installments ?? ""} onChange={(event) => onFields({ ...fields, total_installments: event.target.value })} /></label>
        <label>Monto de cada cuota según el banco<input type="number" min="0.01" step="0.01" value={fields.installment_amount ?? ""} onChange={(event) => onFields({ ...fields, installment_amount: event.target.value })} /><small>Obligatorio para calcular el costo y el cronograma.</small></label>
        <label>TEA (%) <small>(solo si aparece)</small><input type="number" min="0" step="0.0001" value={fields.annual_interest_rate ?? ""} onChange={(event) => onFields({ ...fields, annual_interest_rate: event.target.value })} /></label>
        <label>TCEA (%) <small>(solo si aparece)</small><input type="number" min="0" step="0.0001" value={fields.tcea ?? ""} onChange={(event) => onFields({ ...fields, tcea: event.target.value })} /></label>
      </>}</div>
      {missing.length ? <div className="document-missing"><strong>Completa antes de confirmar:</strong><ul>{missing.map((field) => <li key={field}>{missingFieldLabels[field] || "Dato pendiente"}</li>)}</ul></div> : null}
      {fields._evidence?.length ? <details className="document-evidence"><summary>Cómo se identificaron los datos</summary><ul>{fields._evidence.map((item) => <li key={item}>{item}</li>)}</ul></details> : null}
      <footer><button type="button" className="danger-text-button" onClick={onDiscard} disabled={processing}>No corresponde a mis finanzas</button><button type="button" className="primary-button" onClick={onConfirm} disabled={processing || missing.length > 0}>{processing ? "Guardando…" : missing.length ? "Completa los datos obligatorios" : "Confirmar datos"}</button></footer>
    </>}
  </div></div>;
}

type PaymentProps = { debt: DebtListResponse["results"][number]; mode: PaymentMode; form: PaymentForm; accounts: Account[]; installments: DebtInstallment[]; preview: DebtExtraPaymentPreviewResponse | null; paying: boolean; savingQuote: boolean; onForm: (form: PaymentForm) => void; onPreview: () => void; onSaveQuote: () => void; onSubmit: (event: FormEvent) => void; onClose: () => void };
function PaymentModal({ debt, mode, form, accounts, installments, preview, paying, savingQuote, onForm, onPreview, onSaveQuote, onSubmit, onClose }: PaymentProps) {
  const officialQuote = debt.financial_summary.payoff_breakdown.source.startsWith("bank_quote");
  return <div className="modal-overlay"><div className="modal-card payment-modal" role="dialog" aria-modal="true">
    <header><div><span className="eyebrow">{mode === "extra" ? "Prepago a capital" : mode === "payoff" ? "Cancelar deuda" : "Registrar pago"}</span><h2>{debt.name}</h2><p>{mode === "extra" ? "El banco puede aplicar el prepago reduciendo plazo o cuota. Confirma la modalidad elegida." : mode === "payoff" ? `${officialQuote ? "Monto oficial del banco" : "Estimación de Rédito"}: ${money(debt.financial_summary.payoff_amount)}` : "Registra solo pagos que ya realizaste."}</p></div><button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar"><TablerIcon name="x" size={20} /></button></header>
    <form onSubmit={onSubmit}>
      <label>Cuenta desde donde pagaste<select value={form.account} onChange={(event) => onForm({ ...form, account: event.target.value })} required><option value="">Selecciona una cuenta</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name} · {money(account.balance, account.currency)}</option>)}</select></label>
      {mode === "installment" ? <><label>Cuota pagada<select value={form.installment} onChange={(event) => onForm({ ...form, installment: event.target.value })} required><option value="">Selecciona una cuota pendiente</option>{installments.filter((item) => item.payment_status !== "paid").map((item) => <option key={item.id} value={item.id}>Cuota #{item.installment_number} · pendiente {money(item.remaining_amount)} · {dateLabel(item.due_date)}</option>)}</select></label><label>Monto efectivamente pagado<input type="number" min="0.01" step="0.01" value={form.amount} onChange={(event) => onForm({ ...form, amount: event.target.value })} required /></label></> : mode === "extra" ? <label>Abono a capital<input type="number" min="0.01" step="0.01" value={form.amount} onChange={(event) => onForm({ ...form, amount: event.target.value })} required /></label> : <><label>Monto de cancelación informado por el banco<input type="number" min="0.01" step="0.01" value={form.amount} onChange={(event) => onForm({ ...form, amount: event.target.value })} placeholder="Ej. 2058.71" required /></label><button type="button" className="secondary-button" onClick={onSaveQuote} disabled={savingQuote || !form.amount || !form.payment_date}>{savingQuote ? "Actualizando…" : "Usar monto oficial del banco"}</button><div className={`payoff-confirmation ${officialQuote ? "official" : ""}`}><strong>{money(debt.financial_summary.payoff_amount)}</strong><span>{officialQuote ? `Cotización del banco del ${dateLabel(debt.financial_summary.payoff_breakdown.quote_date)}.` : "Estimación del sistema. Registra la cifra del banco para reemplazarla."}</span></div></>}
      <label>{mode === "payoff" ? "Fecha de la cotización y del pago" : "Fecha del pago"}<input type="date" value={form.payment_date} onChange={(event) => onForm({ ...form, payment_date: event.target.value })} required /></label>
      <label>Nota <small>(opcional)</small><input value={form.notes} onChange={(event) => onForm({ ...form, notes: event.target.value })} placeholder="Ej. operación del app del banco" /></label>
      {mode === "extra" ? <button type="button" className="secondary-button" onClick={onPreview} disabled={!form.account || !form.amount}>Calcular impacto antes de pagar</button> : null}
      {preview ? <div className="extra-payment-preview"><span>Interés evitado <strong>{money(preview.preview.avoided_interest)}</strong></span><span>Meses ahorrados <strong>{preview.preview.months_saved}</strong></span><span>Nueva fecha final <strong>{dateLabel(preview.preview.projected_end_date)}</strong></span></div> : null}
      <div className="payment-safety-note"><TablerIcon name="shield-check" size={19} /><p>{mode === "payoff" ? "La cotización del banco puede cambiar cada día. Confirma nuevamente el monto antes de registrar el pago." : "El pago se descontará de la cuenta seleccionada y quedará conciliado en tus movimientos."}</p></div>
      <footer><button type="button" className="secondary-button" onClick={onClose}>Cancelar</button><button type="submit" className="primary-button" disabled={paying || (mode === "extra" && !preview)}>{paying ? "Registrando…" : mode === "payoff" ? "Confirmar cancelación" : "Registrar pago"}</button></footer>
    </form>
  </div></div>;
}

export default Debts;
