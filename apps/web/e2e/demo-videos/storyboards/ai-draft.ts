import type { Page } from "@playwright/test";
import {
  caption,
  click,
  hold,
  hover,
  press,
  type Step,
  type Storyboard,
  type,
  uncaption,
  waitFor,
} from "../steps";
import { css, pill, text } from "../targets";

const drafted = css("[data-design=row]", "Draft ready");
const draftCard = css("[data-design=draft-card]");
const draftBody = (page: Page) =>
  page.getByRole("textbox", { name: "Draft reply" });

export const reviewDraft: readonly Step[] = [
  click(pill("Needs reply"), 400),
  caption("Drafts are waiting before you open a thread"),
  hover(drafted, 1500),
  click(drafted, 300),
  waitFor(draftCard),
  caption(
    "Avazal wrote the reply in your voice",
    "With the whole thread as context"
  ),
  hover(draftCard, 2600),
];

export const sendDraft: readonly Step[] = [
  caption("Tweak it, then send"),
  click(draftBody, 200),
  press("Control+End", 300),
  type(" Talk Thursday!", 900),
  click(css("[data-design=send]"), 300),
  waitFor(text("Undo"), 300),
  caption("Sent, with a moment to undo"),
  hold(2200),
];

export const aiDraft: Storyboard = {
  name: "ai-draft",
  title: "AI drafts",
  summary: "Open a thread, review the reply Avazal drafted, and send it",
  steps: [...reviewDraft, ...sendDraft, uncaption, hold(800)],
};
