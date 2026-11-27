import { expect, test } from "@playwright/test";

const profile = {
  gross_amount: null,
  labor_relationship: null,
  execution_day: null,
  current_step: "budget",
  notification_email: "ana@example.com",
  timezone: "America/Lima",
  whatsapp_opt_in: false,
  auto_mode_enabled: false,
  automation_mode: "manual",
  income_institution: null,
  income_institution_detail: null,
  income_account_last4: "",
  income_reference_status: "not_found",
  income_reference_source: "",
  income_reference_detected_at: null,
  income_reference_candidates: [],
  ignored_read_count: 0,
  daily_summary_time: "21:00:00",
  completed_at: null,
  selected_banks: [],
  gmail_connected: false,
  whatsapp_verified: false,
  telegram_verified: false,
};

test("muestra el onboarding bancario en escritorio y móvil", async ({ page, context }) => {
  await context.addCookies([
    { name: "__access", value: "test-access", url: "http://127.0.0.1:5173" },
    { name: "__refresh", value: "test-refresh", url: "http://127.0.0.1:5173" },
    { name: "user_data", value: JSON.stringify({ id: "1", first_name: "Ana", last_name: "López", email: "ana@example.com", phone: "+51987654321", address: "Lima", is_wallets: false }), url: "http://127.0.0.1:5173" },
  ]);
  await page.route("**/api/onboarding/profile/", (route) => route.fulfill({ json: profile }));
  await page.route("**/api/wallets/labor-relationships/", (route) => route.fulfill({ json: [{ id: "1", name: "Planilla", description: "Contrato dependiente" }] }));
  await page.route("**/api/integrations/financial-institutions/**", (route) => route.fulfill({ json: [{ id: "1", code: "BCP", name: "Banco de Crédito del Perú", country_code: "PE", brand_color: "#0056A6", logo_url: "", parser_key: "bcp" }] }));
  await page.route("**/api/integrations/gmail/connection/", (route) => route.fulfill({ json: { status: "revoked", provider: "gmail", scopes: [], is_mock: false } }));
  await page.route("**/api/integrations/telegram/connection/", (route) => route.fulfill({ json: { status: "disconnected" } }));

  await page.goto("/onboarding");
  await expect(page.getByRole("heading", { name: "Configura tu presupuesto base" })).toBeVisible();
  await expect(page.getByText("Paso 1 de 4 · Presupuesto")).toBeVisible();
  await expect(page.getByLabel("Ingreso bruto mensual (S/)")).toBeVisible();
});
