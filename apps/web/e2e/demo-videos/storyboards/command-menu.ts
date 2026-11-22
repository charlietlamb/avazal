import type { Page } from "@playwright/test";
import {
  caption,
  hold,
  press,
  type Step,
  type Storyboard,
  settle,
  type,
  uncaption,
  waitFor,
} from "../steps";

const menu = (page: Page) => page.getByRole("dialog", { name: "Command menu" });
const option = (label: RegExp) => (page: Page) =>
  menu(page).getByRole("option", { name: label });

export const jumpAnywhere: readonly Step[] = [
  caption(
    "Everything is a keystroke away",
    "⌘K searches mail, Slack, calendar and commands"
  ),
  press("Mod+k", 300),
  waitFor(menu, 900),
  type("northwind", 1600),
  press("ArrowDown", 600),
  press("ArrowUp", 700),
  press("Enter", 600),
  settle,
  hold(1800),
];

const runCommand: readonly Step[] = [
  caption("Commands too, without the mouse"),
  press("Mod+k", 300),
  waitFor(menu, 500),
  type("theme", 600),
  waitFor(option(/^Toggle theme/), 700),
  press("Enter", 2200),
];

export const commandMenu: Storyboard = {
  name: "command-menu",
  title: "Command menu and keyboard",
  summary: "⌘K to search mail and Slack at once, and run commands by name",
  steps: [...jumpAnywhere, ...runCommand, uncaption, hold(800)],
};
