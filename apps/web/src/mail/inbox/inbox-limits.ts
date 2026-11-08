import { type MailView, viewKey } from "@/mail/state/mail-view";

const INBOX_PAGE_SIZE = 100;

const limits = new Map<string, number>();

export const inboxLimit = (view: MailView) =>
  limits.get(viewKey(view)) ?? INBOX_PAGE_SIZE;

export const growInboxLimit = (view: MailView) => {
  limits.set(viewKey(view), inboxLimit(view) + INBOX_PAGE_SIZE);
};

export const mayHaveMore = (view: MailView, loaded: number) =>
  loaded >= inboxLimit(view);
