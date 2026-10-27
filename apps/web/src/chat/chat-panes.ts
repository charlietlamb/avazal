import type { ExternalId } from "@avazal/schema/chat-ids";
import type { ChatSearch, DetailsTab, PreferencesPage } from "@/chat/chat-view";
import { type CrossLink, parseCrossLinkParam } from "@/chat/cross-link";

export interface ChatPanes {
  readonly details: DetailsTab | null;
  readonly linked: CrossLink | null;
  readonly prefs: PreferencesPage | null;
  readonly profile: ExternalId | null;
}

export const NO_PANES: ChatPanes = {
  details: null,
  linked: null,
  prefs: null,
  profile: null,
};

export const panesOf = (search: ChatSearch): ChatPanes => ({
  details: search.details ?? null,
  linked: parseCrossLinkParam(search.linked),
  prefs: search.prefs ?? null,
  profile: search.profile ?? null,
});
