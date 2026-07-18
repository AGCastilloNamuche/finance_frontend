import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import AuthInput from "./AuthInput";

describe("AuthInput", () => {
  it("applies the compact login-style variant without changing the input API", () => {
    render(
      <AuthInput
        compact
        id="profile-name"
        name="first_name"
        label="Nombre"
        value="Anthony"
        onChange={() => undefined}
      />,
    );

    const input = screen.getByLabelText("Nombre");
    expect(input).toHaveValue("Anthony");
    expect(input.closest(".auth-field")).toHaveClass("auth-field--compact");
    expect(input.closest(".auth-input-control")).toBeInTheDocument();
  });

  it("keeps the default login input unchanged", () => {
    render(
      <AuthInput
        id="login-email"
        name="email"
        label="Correo electrónico"
        type="email"
      />,
    );

    expect(
      screen.getByLabelText("Correo electrónico").closest(".auth-field"),
    ).not.toHaveClass("auth-field--compact");
  });
});
