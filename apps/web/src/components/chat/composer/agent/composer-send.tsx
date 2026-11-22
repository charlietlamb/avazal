import { use } from "react";
import {
  startingAgent,
  useComposerAgentContext,
} from "@/components/chat/composer/agent/composer-agent-context";
import { useComposer } from "@/components/chat/composer/frame/composer-context";
import { ComposerSchedule } from "@/components/chat/composer/schedule/composer-schedule";
import { ComposerSubmit } from "@/components/chat/composer/toolbar/composer-submit";
import { SendButton } from "@/components/chat/composer/toolbar/send-button";
import { ConversationComposerContext } from "@/components/chat/composer/variants/conversation-composer-context";

export function ComposerSend() {
  const agent = useComposerAgentContext();
  const { actions, state } = useComposer();
  const creating = use(ConversationComposerContext)?.state.surface != null;
  if (startingAgent(agent) || creating) {
    return (
      <SendButton
        keys="enter"
        label={creating ? "Create" : "Start"}
        onSubmit={actions.submit}
        ready={state.ready}
      />
    );
  }
  return (
    <ComposerSubmit>
      <ComposerSchedule />
    </ComposerSubmit>
  );
}
