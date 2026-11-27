import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import BankMultiSelect from "./BankMultiSelect";

const banks = [
  { id: "1", code: "BCP", name: "Banco de Crédito del Perú", country_code: "PE", brand_color: "#0056A6", logo_url: "", parser_key: "bcp" },
  { id: "2", code: "INTERBANK", name: "Interbank", country_code: "PE", brand_color: "#00A94F", logo_url: "", parser_key: "interbank" },
];

describe("BankMultiSelect", () => {
  it("permite buscar y seleccionar varios bancos", async () => {
    const user = userEvent.setup();
    const change = vi.fn();
    render(<BankMultiSelect banks={banks} selectedIds={[]} manualBanks={[]} onSelectedIdsChange={change} onManualBanksChange={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /instituciones que utilizas/i }));
    await user.type(screen.getByPlaceholderText("Buscar banco..."), "inter");
    expect(screen.queryByText("Banco de Crédito del Perú")).not.toBeInTheDocument();
    await user.click(screen.getByText("Interbank"));
    expect(change).toHaveBeenCalledWith(["2"]);
  });

  it("valida el remitente de un banco manual", async () => {
    const manualChange = vi.fn();
    render(<BankMultiSelect banks={banks} selectedIds={[]} manualBanks={[]} onSelectedIdsChange={vi.fn()} onManualBanksChange={manualChange} />);
    fireEvent.click(screen.getByRole("button", { name: /instituciones que utilizas/i }));
    fireEvent.click(screen.getByText("Añadir banco manualmente"));
    fireEvent.change(screen.getByPlaceholderText("Nombre del banco"), { target: { value: "Mi caja" } });
    const add = screen.getByRole("button", { name: "Agregar" });
    expect(add).toBeDisabled();
    fireEvent.change(screen.getByPlaceholderText("correo@banco.com"), { target: { value: "avisos@micaja.pe" } });
    fireEvent.click(add);
    expect(manualChange).toHaveBeenCalledWith([{ name: "Mi caja", sender: "avisos@micaja.pe" }]);
  });
});
