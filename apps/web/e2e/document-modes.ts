import type { Page } from "@playwright/test";

export const viewSource = (page: Page) =>
  page
    .getByRole("button", { name: "View Markdown source", exact: true })
    .click();

export const viewRendered = (page: Page) =>
  page.getByRole("button", { name: "View rendered", exact: true }).click();
