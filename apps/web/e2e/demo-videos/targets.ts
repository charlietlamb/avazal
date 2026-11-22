import type { Target } from "./director";

const startsWith = (text: string) =>
  new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);

export const rail =
  (
    space: "Home" | "Notifications" | "Email" | "Calendar" | "Files" | "Agents"
  ): Target =>
  (page) =>
    page.getByRole("link", { name: startsWith(space) });

export const pill =
  (label: string): Target =>
  (page) =>
    page.locator("[data-design=pill]", { hasText: label });

export const css =
  (selector: string, text?: string | RegExp): Target =>
  (page) =>
    page.locator(selector, text === undefined ? undefined : { hasText: text });

export const link =
  (name: string | RegExp): Target =>
  (page) =>
    page.getByRole("link", { name });

export const text =
  (value: string | RegExp): Target =>
  (page) =>
    page.getByText(value);
