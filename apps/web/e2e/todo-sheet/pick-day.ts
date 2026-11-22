import type { Page } from "@playwright/test";

export const pickDay = (page: Page) =>
  page
    .locator(
      '[data-design="todo-date-picker"] [data-day]:not([data-today],[data-selected],[data-outside]) button'
    )
    .first()
    .click();
