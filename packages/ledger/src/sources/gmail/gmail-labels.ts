export const GMAIL_LABELS = [
  { id: "INBOX", name: "Inbox" },
  { id: "IMPORTANT", name: "Important" },
  { id: "STARRED", name: "Starred" },
] as const;

const KNOWN: ReadonlySet<string> = new Set(GMAIL_LABELS.map(({ id }) => id));

export const choosableLabels = (ids: readonly string[]) =>
  ids.length > 0 && ids.every((id) => KNOWN.has(id));
