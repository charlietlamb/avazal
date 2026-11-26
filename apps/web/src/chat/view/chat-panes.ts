import type { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatSearch, DetailsTab } from "@/chat/view/chat-view";

export interface ChatPanes {
  readonly details: DetailsTab | null;
  readonly profile: ExternalId | null;
}

export const NO_PANES: ChatPanes = {
  details: null,
  profile: null,
};

export const panesOf = (search: ChatSearch): ChatPanes => ({
  details: search.details ?? null,
  profile: search.profile ?? null,
});
