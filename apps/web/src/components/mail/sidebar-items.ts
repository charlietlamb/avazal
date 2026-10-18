import {
  CheckIcon,
  ClockIcon,
  type Icon,
  NotepadIcon,
  PaperPlaneTiltIcon,
  TrayIcon,
} from "@phosphor-icons/react";
import type { MailCounts } from "@/mail/mail-selectors";
import { findView, type ViewId } from "@/mail/views";

export type CountTone = "muted" | "brand" | "faint";

interface SidebarItemBase {
  readonly count?: keyof MailCounts;
  readonly countTone: CountTone;
  readonly hideZero: boolean;
  readonly isActive: (view: ViewId) => boolean;
  readonly label: string;
  readonly view: ViewId;
}

export type SidebarItem = SidebarItemBase &
  (
    | { readonly kind: "icon"; readonly icon: Icon }
    | { readonly kind: "dot"; readonly dot: string }
  );

const isView = (target: ViewId) => (view: ViewId) => view === target;

export const MAILBOX_ITEMS: readonly SidebarItem[] = [
  {
    kind: "icon",
    icon: TrayIcon,
    label: "Inbox",
    view: "needs-reply",
    count: "inbox",
    countTone: "muted",
    hideZero: true,
    isActive: (view) => findView(view)?.kind === "tab",
  },
  {
    kind: "icon",
    icon: NotepadIcon,
    label: "Drafts",
    view: "drafts",
    count: "drafts",
    countTone: "brand",
    hideZero: true,
    isActive: isView("drafts"),
  },
  {
    kind: "icon",
    icon: ClockIcon,
    label: "Reminders",
    view: "reminders",
    count: "reminders",
    countTone: "faint",
    hideZero: true,
    isActive: isView("reminders"),
  },
  {
    kind: "icon",
    icon: PaperPlaneTiltIcon,
    label: "Sent",
    view: "sent",
    countTone: "faint",
    hideZero: true,
    isActive: isView("sent"),
  },
  {
    kind: "icon",
    icon: CheckIcon,
    label: "Done",
    view: "done",
    countTone: "faint",
    hideZero: true,
    isActive: isView("done"),
  },
];

const never = () => false;

export const VIEW_ITEMS: readonly SidebarItem[] = [
  {
    kind: "dot",
    dot: "bg-category-needs-reply",
    label: "Needs reply",
    view: "needs-reply",
    count: "needsReply",
    countTone: "faint",
    hideZero: false,
    isActive: never,
  },
  {
    kind: "dot",
    dot: "bg-category-investors",
    label: "Investors",
    view: "investors",
    count: "investors",
    countTone: "faint",
    hideZero: false,
    isActive: isView("investors"),
  },
  {
    kind: "dot",
    dot: "bg-category-customers",
    label: "Customers",
    view: "customers",
    count: "customers",
    countTone: "faint",
    hideZero: false,
    isActive: isView("customers"),
  },
  {
    kind: "dot",
    dot: "bg-category-updates",
    label: "Updates",
    view: "updates",
    count: "updates",
    countTone: "faint",
    hideZero: false,
    isActive: never,
  },
];
