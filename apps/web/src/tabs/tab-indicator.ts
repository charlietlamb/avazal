export type TabIndicator =
  | { readonly kind: "count"; readonly count: number }
  | { readonly kind: "dot" };

export interface ChatUnread {
  readonly direct: boolean;
  readonly mentions: number;
  readonly muted: boolean;
  readonly unread: number;
}

const DOT: TabIndicator = { kind: "dot" };

export const countIndicator = (count: number): TabIndicator | null =>
  count > 0 ? { kind: "count", count } : null;

export const unreadIndicator = (unread: boolean): TabIndicator | null =>
  unread ? DOT : null;

export const chatIndicator = (
  row: ChatUnread | undefined
): TabIndicator | null => {
  if (row === undefined || row.muted) {
    return null;
  }
  if (row.direct) {
    return countIndicator(Math.max(row.unread, row.mentions));
  }
  return countIndicator(row.mentions) ?? unreadIndicator(row.unread > 0);
};
