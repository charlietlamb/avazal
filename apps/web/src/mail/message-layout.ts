import type { ThreadMessage } from "@avazal/schema/mail-ai";

export type MessageEntry =
  | { readonly kind: "collapsed"; readonly message: ThreadMessage }
  | { readonly kind: "fold"; readonly messages: readonly ThreadMessage[] }
  | { readonly kind: "expanded"; readonly message: ThreadMessage };

export type MessageLayout =
  | { readonly kind: "solo"; readonly message: ThreadMessage }
  | { readonly kind: "list"; readonly entries: readonly MessageEntry[] };

const FOLD_ABOVE = 5;
const KEPT_BEFORE_NEWEST = 2;

const opensByDefault = (message: ThreadMessage) =>
  message.deliveryFailures.length > 0;

const entryFor =
  (toggled: ReadonlySet<string>) =>
  (message: ThreadMessage): MessageEntry =>
    toggled.has(message.id) === opensByDefault(message)
      ? { kind: "collapsed", message }
      : { kind: "expanded", message };

const earlierEntries = (
  earlier: readonly ThreadMessage[],
  open: ReadonlySet<string>,
  unfolded: boolean
): readonly MessageEntry[] => {
  const toEntry = entryFor(open);
  const first = earlier[0];
  if (unfolded || earlier.length < FOLD_ABOVE || !first) {
    return earlier.map(toEntry);
  }
  return [
    toEntry(first),
    { kind: "fold", messages: earlier.slice(1, -KEPT_BEFORE_NEWEST) },
    ...earlier.slice(-KEPT_BEFORE_NEWEST).map(toEntry),
  ];
};

export const messageLayout = ({
  messages,
  open,
  unfolded,
}: {
  readonly messages: readonly ThreadMessage[];
  readonly open: ReadonlySet<string>;
  readonly unfolded: boolean;
}): MessageLayout => {
  const newest = messages.at(-1);
  if (!newest || messages.length === 1) {
    return newest
      ? { kind: "solo", message: newest }
      : { kind: "list", entries: [] };
  }
  return {
    kind: "list",
    entries: [
      ...earlierEntries(messages.slice(0, -1), open, unfolded),
      { kind: "expanded", message: newest },
    ],
  };
};
