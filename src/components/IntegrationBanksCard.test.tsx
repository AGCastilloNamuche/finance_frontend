import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import IntegrationBanksCard from "./IntegrationBanksCard";

const banks = [
  {
    id: "bcp-id",
    code: "BCP",
    name: "Banco de Crédito del Perú",
    country_code: "PE",
    brand_color: "#0056a6",
    logo_url: "",
    parser_key: "bcp",
  },
  {
    id: "interbank-id",
    code: "INTERBANK",
    name: "Interbank",
    country_code: "PE",
    brand_color: "#00a94f",
    logo_url: "",
    parser_key: "interbank",
  },
];

describe("IntegrationBanksCard", () => {
  it("muestra la selección del usuario separada del catálogo del sistema", async () => {
    const user = userEvent.setup();
    const change = vi.fn();

    render(
      <IntegrationBanksCard
        banks={banks}
        dirty={false}
        manualBanks={[
          { name: "Mi caja", sender: "avisos@micaja.pe" },
        ]}
        onManualBanksChange={vi.fn()}
        onSave={vi.fn()}
        onSelectedIdsChange={change}
        saving={false}
        selectedIds={["bcp-id"]}
      />,
    );

    expect(screen.getByText("Banco de Crédito del Perú")).toBeInTheDocument();
    expect(screen.getByText("Mi caja")).toBeInTheDocument();
    expect(screen.getByText("avisos@micaja.pe")).toBeInTheDocument();
    expect(screen.getByText("2 seleccionados")).toBeInTheDocument();

    await user.click(
      screen.getByText("Bancos disponibles en Rédito"),
    );
    await user.click(
      screen.getByRole("button", { name: /Interbank/i }),
    );
    expect(change).toHaveBeenCalledWith(["bcp-id", "interbank-id"]);
  });

  it("agrega un banco manual mediante nombre y correo", async () => {
    const user = userEvent.setup();
    const change = vi.fn();

    render(
      <IntegrationBanksCard
        banks={banks}
        dirty={false}
        manualBanks={[]}
        onManualBanksChange={change}
        onSave={vi.fn()}
        onSelectedIdsChange={vi.fn()}
        saving={false}
        selectedIds={[]}
      />,
    );

    await user.type(screen.getByLabelText("Nombre del banco"), "Caja Norte");
    await user.type(
      screen.getByLabelText("Correo remitente"),
      "ALERTAS@CAJANORTE.PE",
    );
    await user.click(screen.getByRole("button", { name: "Agregar" }));

    expect(change).toHaveBeenCalledWith([
      { name: "Caja Norte", sender: "alertas@cajanorte.pe" },
    ]);
  });

  it("solo permite guardar cuando existen cambios", () => {
    const save = vi.fn();
    const { rerender } = render(
      <IntegrationBanksCard
        banks={banks}
        dirty={false}
        manualBanks={[]}
        onManualBanksChange={vi.fn()}
        onSave={save}
        onSelectedIdsChange={vi.fn()}
        saving={false}
        selectedIds={[]}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Guardar bancos" }),
    ).toBeDisabled();

    rerender(
      <IntegrationBanksCard
        banks={banks}
        dirty
        manualBanks={[]}
        onManualBanksChange={vi.fn()}
        onSave={save}
        onSelectedIdsChange={vi.fn()}
        saving={false}
        selectedIds={["bcp-id"]}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Guardar bancos" }),
    ).toBeEnabled();
  });
});
