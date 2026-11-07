import type { ExternalId } from "@avazal/schema/chat/ids";
import type {
  ChatSearch,
  DetailsTab,
  PreferencesPage,
} from "@/chat/view/chat-view";

export interface ChatPanes {
  readonly details: DetailsTab | null;
  readonly prefs: PreferencesPage | null;
  readonly profile: ExternalId | null;
}

export const NO_PANES: ChatPanes = {
  details: null,
  prefs: null,
  profile: null,
};

export const panesOf = (search: ChatSearch): ChatPanes => ({
  details: search.details ?? null,
  prefs: search.prefs ?? null,
  profile: search.profile ?? null,
});
