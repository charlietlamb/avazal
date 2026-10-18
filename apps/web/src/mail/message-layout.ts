import type { Contact, Message, Thread } from "@avazal/schema/mail";
import { isDraftStale } from "@/mail/thread";

export type MessageEntry =
  | { readonly kind: "collapsed"; readonly message: Message }
  | { readonly kind: "fold"; readonly messages: readonly Message[] }
  | { readonly kind: "new" }
  | { readonly kind: "expanded"; readonly message: Message };

export type MessageLayout =
  | { readonly kind: "solo"; readonly message: Message }
  | { readonly kind: "list"; readonly entries: readonly MessageEntry[] };

const FOLD_AFTER = 3;

const collapsed = (message: Message): MessageEntry => ({
  kind: "collapsed",
  message,
});

const foldEarlier = (
  earlier: readonly Message[],
  expanded: boolean
): readonly MessageEntry[] => {
  const first = earlier[0];
  const last = earlier.at(-1);
  if (expanded || earlier.length <= FOLD_AFTER || !first || !last) {
    return earlier.map(collapsed);
  }
  return [
    collapsed(first),
    { kind: "fold", messages: earlier.slice(1, -1) },
    collapsed(last),
  ];
};

const splitPoint = (thread: Thread, self: Contact) => {
  const basedOn = isDraftStale(thread, self)
    ? thread.messages.findIndex(
        (message) => message.id === thread.draft?.basedOn
      )
    : -1;
  return basedOn >= 0
    ? { cut: basedOn + 1, fresh: true }
    : { cut: thread.messages.length - 1, fresh: false };
};

export const messageLayout = ({
  thread,
  self,
  expanded,
}: {
  readonly thread: Thread;
  readonly self: Contact;
  readonly expanded: boolean;
}): MessageLayout => {
  const [only] = thread.messages;
  if (only && thread.messages.length === 1) {
    return { kind: "solo", message: only };
  }
  const { cut, fresh } = splitPoint(thread, self);
  const later = thread.messages.slice(cut);
  const newest = later.at(-1);
  const divider: readonly MessageEntry[] = fresh ? [{ kind: "new" }] : [];
  const last: readonly MessageEntry[] = newest
    ? [{ kind: "expanded", message: newest }]
    : [];
  return {
    kind: "list",
    entries: [
      ...foldEarlier(thread.messages.slice(0, cut), expanded),
      ...divider,
      ...later.slice(0, -1).map(collapsed),
      ...last,
    ],
  };
};
