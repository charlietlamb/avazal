import type { OutboxId } from "@avazal/schema/mail/sending/outbox";
import { useRouterState } from "@tanstack/react-router";
import {
  type ComposeTarget,
  type MailSearchInput,
  mailView,
  validateMailSearch,
} from "@/mail/data/mail-search";
import type { MailView } from "@/mail/state/mail-view";

export interface MailRoute {
  readonly compose: ComposeTarget | null;
  readonly sendId: OutboxId | null;
  readonly threadId: string | null;
  readonly view: MailView;
}

export const parseMailRoute = (search: MailSearchInput): MailRoute => {
  const parsed = validateMailSearch(search);
  return {
    view: mailView(parsed),
    threadId: parsed.thread ?? null,
    compose: parsed.compose ?? null,
    sendId: parsed.send ?? null,
  };
};

export function useMailRoute(): MailRoute {
  const search = useRouterState({
    select: (state) => state.location.search,
  });
  return parseMailRoute(search as MailSearchInput);
}
