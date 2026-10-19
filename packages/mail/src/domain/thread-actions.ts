import type { ThreadAction } from "@avazal/schema/mail-ai";
import type { ProviderMessage } from "../ports/mail-provider";

type ChangeField = "unread" | "inbox";

interface ThreadMessageLabels {
  readonly id: string;
  readonly internalDate: Date;
  readonly labels: readonly string[];
}

interface ActionEffect {
  readonly field: ChangeField;
  readonly label: string;
  readonly present: boolean;
  readonly stampsArchive: boolean;
  readonly targets: (
    messages: readonly ThreadMessageLabels[]
  ) => readonly ThreadMessageLabels[];
}

const labelled = (label: string) => (message: ThreadMessageLabels) =>
  message.labels.includes(label);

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
    label: "UNREAD",
    present: false,
    stampsArchive: false,
    targets: (messages) => messages.filter(labelled("UNREAD")),
  },
  markUnread: {
    field: "unread",
    label: "UNREAD",
    present: true,
    stampsArchive: false,
    targets: (messages) =>
      messages.some(labelled("UNREAD")) ? [] : latest(messages),
  },
  archive: {
    field: "inbox",
    label: "INBOX",
    present: false,
    stampsArchive: true,
    targets: (messages) => messages.filter(labelled("INBOX")),
  },
};

const withAction = (
  labels: readonly string[],
  action: ThreadAction
): readonly string[] => {
  const { label, present } = ACTION_EFFECTS[action];
  const without = labels.filter((candidate) => candidate !== label);
  return present ? [...without, label] : without;
};

export const withPendingActions = (
  header: ProviderMessage,
  actions: readonly ThreadAction[]
): ProviderMessage => {
  if (actions.length === 0) {
    return header;
  }
  const labelIds = actions.reduce(withAction, header.labelIds);
  return {
    ...header,
    labelIds,
    unread: labelIds.includes("UNREAD"),
    folder:
      header.folder === "inbox" && !labelIds.includes("INBOX")
        ? "archive"
        : header.folder,
  };
};
