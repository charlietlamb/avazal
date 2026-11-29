import type {
  ReactionSignal,
  ReactionSignalEvent,
} from "@avazal/schema/assistant/home";
import type { ReactionVerb } from "@avazal/schema/assistant/reactions";
import type { DefaultAgent } from "@avazal/schema/chat/messages/saved";
import type { EmojiName } from "@avazal/schema/slack/ids";
import { useChatPreferences } from "@/chat/view/use-chat-preferences";
import {
  signalsWith,
  triggersWith,
} from "@/components/settings/slack/reaction-rows";

export function useReactionPrefs() {
  const { loaded, preferences, set } = useChatPreferences();
  const {
    defaultAgent,
    reactionSignals: signals,
    reactionTriggers: triggers,
  } = preferences;
  return {
    loaded,
    defaultAgent,
    signals,
    triggers,
    setSignal: (event: ReactionSignalEvent, patch: Partial<ReactionSignal>) =>
      set({ reactionSignals: signalsWith(signals, event, patch) }),
    setTrigger: (verb: ReactionVerb, emoji: EmojiName) =>
      set({ reactionTriggers: triggersWith(triggers, verb, emoji) }),
    setDefaultAgent: (agent: DefaultAgent | null) =>
      set({ defaultAgent: agent }),
  };
}
