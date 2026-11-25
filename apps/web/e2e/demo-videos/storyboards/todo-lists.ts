import type { Page } from "@playwright/test";
import {
  caption,
  click,
  hold,
  hover,
  type Storyboard,
  uncaption,
  waitFor,
} from "../steps";
import { conversationTab, rail } from "../targets";

const openRow = (page: Page) =>
  page
    .locator("[data-design=todo-row]")
    .filter({ has: page.getByRole("button", { name: "Mark done" }) });
const firstOpen = (page: Page) => openRow(page).first();
const tick = (page: Page) =>
  firstOpen(page).getByRole("button", { name: "Mark done" });
const secondTitle = (page: Page) =>
  openRow(page).nth(1).locator("[data-design=todo-title]");

export const todoLists: Storyboard = {
  name: "todo-lists",
  title: "Todo and lists",
  summary: "Slack Lists as a todo sheet: status, owners, and done in a click",
  steps: [
    click(rail("Home"), 300),
    caption("Slack Lists, as a real todo sheet"),
    click(conversationTab("Q4 launch tracker"), 300),
    waitFor(firstOpen, 1600),
    caption("Owners, status, due dates", "Every item links back to its thread"),
    hover(firstOpen, 900),
    hover(secondTitle, 1200),
    caption("Done in one click"),
    click(tick, 2000),
    click(secondTitle, 2800),
    uncaption,
    hold(800),
  ],
};
