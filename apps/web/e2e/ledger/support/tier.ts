import { test } from "@playwright/test";

const readsMock =
  !process.env.VITE_LEDGER_API_URL && process.env.E2E_WEB_MODE !== "production";

export const mockOnly = () =>
  test.skip(!readsMock, "reads the in-browser Ledger mock");
