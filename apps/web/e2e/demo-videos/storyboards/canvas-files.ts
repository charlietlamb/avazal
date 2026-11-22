import type { Page } from "@playwright/test";
import {
  caption,
  click,
  hold,
  hover,
  press,
  type Storyboard,
  type,
  uncaption,
  waitFor,
} from "../steps";
import { button, conversationTab, rail } from "../targets";

const editor = (page: Page) =>
  page
    .locator("main section")
    .filter({ has: page.getByRole("heading", { name: "Launch checklist" }) });
const checklist = (page: Page) =>
  editor(page).getByRole("heading", { name: "Launch checklist" });
const documentEditor = (page: Page) =>
  page.getByRole("textbox", { name: "Document editor" });
const milestones = (page: Page) => editor(page).getByRole("table");

export const canvasFiles: Storyboard = {
  name: "canvas-files",
  title: "Canvases and files",
  summary: "Read a Slack canvas in its channel, then write a team document",
  steps: [
    click(rail("Home"), 300),
    caption("Canvases open right in the channel"),
    click(conversationTab("Pilot plan"), 300),
    waitFor(editor, 1600),
    caption("Checklists and tables, as Slack renders them"),
    hover(checklist, 1400),
    hover(milestones, 1800),
    caption("Team documents live in Files"),
    click(rail("Files"), 300),
    click(button("New document"), 900),
    type("Pilot retro", 600),
    press("Enter", 300),
    click(documentEditor, 200),
    press("End", 100),
    press("Enter", 300),
    type("What went well, what to change before the next pilot.", 2000),
    uncaption,
    hold(800),
  ],
};
