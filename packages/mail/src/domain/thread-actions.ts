import type { ThreadAction } from "@avazal/schema/mail/ai";
import type { ProviderMessage, SemanticOp } from "../ports/mail-provider";

type ChangeField = "unread" | "inbox";

interface ThreadMessageLabels {
  readonly id: string;
  readonly internalDate: Date;
  readonly labels: readonly string[];
}

interface ActionEffect {
  readonly add: readonly string[];
  readonly clearsArchive: boolean;
  readonly field: ChangeField;
  readonly op: SemanticOp;
  readonly readiesMessages: boolean;
  readonly remove: readonly string[];
  readonly stampsArchive: boolean;
  readonly targets: (
    messages: readonly ThreadMessageLabels[]
  ) => readonly ThreadMessageLabels[];
}

const labelled = (label: string) => (message: ThreadMessageLabels) =>
  message.labels.includes(label);

const OUT_OF_MAILBOX = ["SENT", "TRASH", "SPAM", "DRAFT"];

const archivedReceived = (message: ThreadMessageLabels) =>
  !message.labels.some(
    (label) => label === "INBOX" || OUT_OF_MAILBOX.includes(label)
  );

const latest = (messages: readonly ThreadMessageLabels[]) =>
  messages.reduce<ThreadMessageLabels[]>(
    (newest, message) =>
      newest[0] === undefined || message.internalDate > newest[0].internalDate
        ? [message]
        : newest,
    []
  );

export const ACTION_EFFECTS: Record<ThreadAction, ActionEffect> = {
  markRead: {
    field: "unread",
    add: [],
    remove: ["UNREAD"],
    op: "markRead",
    readiesMessages: false,
    stampsArchive: false,
    clearsArchive: false,
    targets: (messages) => messages.filter(labelled("UNREAD")),
  },
  markUnread: {
    field: "unread",
    add: ["UNREAD"],
    remove: [],
    op: "markUnread",
    readiesMessages: false,
    stampsArchive: false,
    clearsArchive: false,
    targets: (messages) =>
      messages.some(labelled("UNREAD")) ? [] : latest(messages),
  },
  archive: {
    field: "inbox",
    add: [],
    remove: ["INBOX"],
    op: "archive",
    readiesMessages: false,
    stampsArchive: true,
    clearsArchive: false,
    targets: (messages) => messages.filter(labelled("INBOX")),
  },
  unarchive: {
    field: "inbox",
    add: ["INBOX"],
    remove: [],
    op: "unarchive",
    readiesMessages: false,
    stampsArchive: false,
    clearsArchive: true,
    targets: (messages) => messages.filter(archivedReceived),
  },
};

export const relabel = (
  labels: readonly string[],
  add: readonly string[],
  remove: readonly string[]
): readonly string[] => [
  ...labels.filter((label) => !(remove.includes(label) || add.includes(label))),
  ...add,
];

const labelsAfter = (labels: readonly string[], action: ThreadAction) =>
  relabel(labels, ACTION_EFFECTS[action].add, ACTION_EFFECTS[action].remove);

export const withPendingActions = <H extends Pick<ProviderMessage, "labelIds">>(
  header: H,
  actions: readonly ThreadAction[]
): H => {
  if (actions.length === 0) {
    return header;
  }
  return { ...header, labelIds: actions.reduce(labelsAfter, header.labelIds) };
};
