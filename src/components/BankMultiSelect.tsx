import { IconChevronDown, IconPlus, IconSearch, IconTrash } from "@tabler/icons-react";
import { useEffect, useMemo, useRef, useState } from "react";

import type { FinancialInstitution, ManualBank } from "../utils/integrationApi";
import BankLogo from "./BankLogo";

type BankMultiSelectProps = {
  banks: FinancialInstitution[];
  selectedIds: string[];
  manualBanks: ManualBank[];
  onSelectedIdsChange: (ids: string[]) => void;
  onManualBanksChange: (banks: ManualBank[]) => void;
  error?: string;
};

export default function BankMultiSelect({
  banks,
  selectedIds,
  manualBanks,
  onSelectedIdsChange,
  onManualBanksChange,
  error,
}: BankMultiSelectProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [addingManual, setAddingManual] = useState(false);
  const [manualName, setManualName] = useState("");
  const [manualSender, setManualSender] = useState("");

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const filteredBanks = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("es");
    if (!term) return banks;
    return banks.filter((bank) => `${bank.name} ${bank.code}`.toLocaleLowerCase("es").includes(term));
  }, [banks, search]);

  const toggleBank = (id: string) => {
    onSelectedIdsChange(selectedIds.includes(id) ? selectedIds.filter((item) => item !== id) : [...selectedIds, id]);
  };

  const addManualBank = () => {
    const name = manualName.trim();
    const sender = manualSender.trim().toLowerCase();
    if (!name || !/^\S+@\S+\.\S+$/.test(sender)) return;
    onManualBanksChange([...manualBanks.filter((item) => item.sender !== sender), { name, sender }]);
    setManualName("");
    setManualSender("");
    setAddingManual(false);
  };

  const total = selectedIds.length + manualBanks.length;
  const selectedBanks = banks.filter((bank) => selectedIds.includes(bank.id));

  return (
    <div className={`bank-multiselect${error ? " has-error" : ""}`} ref={rootRef}>
      <label id="bank-selector-label">Instituciones que utilizas <span aria-hidden="true">*</span></label>
      <button
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-labelledby="bank-selector-label"
        className="bank-multiselect-trigger"
        onClick={() => setOpen((current) => !current)}
        type="button"
      >
        <span className="bank-trigger-copy">
          {selectedBanks.length > 0 && (
            <span className="bank-trigger-logos" aria-hidden="true">
              {selectedBanks.slice(0, 3).map((bank) => (
                <BankLogo color={bank.brand_color} code={bank.code} key={bank.id} logoUrl={bank.logo_url} name={bank.name} size="sm" />
              ))}
            </span>
          )}
          <span>{total ? `${total} ${total === 1 ? "seleccionado" : "seleccionados"}` : "Selecciona tus bancos"}</span>
        </span>
        {total > 0 && <strong>{total}</strong>}
        <IconChevronDown className={open ? "is-open" : ""} size={18} />
      </button>

      {open && (
        <div className="bank-multiselect-popover">
          <div className="bank-multiselect-search">
            <IconSearch size={17} />
            <input
              autoFocus
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar banco..."
              type="search"
              value={search}
            />
          </div>
          <ul aria-labelledby="bank-selector-label" role="listbox" aria-multiselectable="true">
            {filteredBanks.length === 0 && <li className="bank-empty-state">No encontramos bancos con ese nombre.</li>}
            {filteredBanks.map((bank) => {
              const selected = selectedIds.includes(bank.id);
              return (
                <li aria-selected={selected} key={bank.id} role="option">
                  <button onClick={() => toggleBank(bank.id)} type="button">
                    <BankLogo color={bank.brand_color} code={bank.code} logoUrl={bank.logo_url} name={bank.name} />
                    <span className="bank-row-copy"><strong>{bank.name}</strong><small>{bank.parser_key ? "Automatización disponible" : "Revisión manual"}</small></span>
                    <span className={`bank-checkbox${selected ? " is-selected" : ""}`} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
          <button className="bank-add-manual" onClick={() => setAddingManual((current) => !current)} type="button">
            <IconPlus size={17} /> Añadir banco manualmente
          </button>
          {addingManual && (
            <div className="bank-manual-form">
              <input onChange={(event) => setManualName(event.target.value)} placeholder="Nombre del banco" value={manualName} />
              <input onChange={(event) => setManualSender(event.target.value)} placeholder="correo@banco.com" type="email" value={manualSender} />
              <button disabled={!manualName.trim() || !/^\S+@\S+\.\S+$/.test(manualSender)} onClick={addManualBank} type="button">Agregar</button>
              <small>Los bancos manuales siempre requerirán revisión.</small>
            </div>
          )}
        </div>
      )}

      {manualBanks.length > 0 && (
        <div className="bank-manual-chips">
          {manualBanks.map((bank) => (
            <span key={bank.sender}>
              {bank.name} · {bank.sender}
              <button aria-label={`Eliminar ${bank.name}`} onClick={() => onManualBanksChange(manualBanks.filter((item) => item.sender !== bank.sender))} type="button">
                <IconTrash size={13} />
              </button>
            </span>
          ))}
        </div>
      )}
      {error && <small className="field-error">{error}</small>}
    </div>
  );
}
