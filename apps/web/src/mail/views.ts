import type { Category, Triage } from "@avazal/schema/mail";

export type Mailbox = "drafts" | "reminders" | "sent" | "done";

export type View =
  | {
      readonly kind: "tab";
      readonly id: string;
      readonly label: string;
      readonly triage: Triage;
    }
  | {
      readonly kind: "mailbox";
      readonly id: string;
      readonly label: string;
      readonly mailbox: Mailbox;
    }
  | {
      readonly kind: "category";
      readonly id: string;
      readonly label: string;
      readonly category: Category;
    };

const VIEWS = [
  {
    kind: "tab",
    id: "needs-reply",
    label: "Needs reply",
    triage: "needs_reply",
  },
  { kind: "tab", id: "waiting", label: "Waiting", triage: "waiting" },
  { kind: "tab", id: "updates", label: "Updates", triage: "update" },
  { kind: "mailbox", id: "drafts", label: "Drafts", mailbox: "drafts" },
  {
    kind: "mailbox",
    id: "reminders",
    label: "Reminders",
    mailbox: "reminders",
  },
  { kind: "mailbox", id: "sent", label: "Sent", mailbox: "sent" },
  { kind: "mailbox", id: "done", label: "Done", mailbox: "done" },
  {
    kind: "category",
    id: "investors",
    label: "Investors",
    category: "investors",
  },
  {
    kind: "category",
    id: "customers",
    label: "Customers",
    category: "customers",
  },
] as const satisfies readonly View[];

export type ViewId = (typeof VIEWS)[number]["id"];

export const DEFAULT_VIEW: ViewId = "needs-reply";

export const INBOX_TABS = VIEWS.filter((view) => view.kind === "tab");

export const findView = (id: string): View | undefined =>
  VIEWS.find((view) => view.id === id);

export const isViewId = (id: string): id is ViewId =>
  findView(id) !== undefined;

export const viewById = (id: ViewId): View =>
  VIEWS.find((view) => view.id === id) ?? VIEWS[0];

export const breadcrumbFor = (view: View): readonly string[] =>
  view.kind === "tab" ? ["Inbox", view.label] : [view.label];
