import {
  startingAgent,
  useComposerAgentContext,
} from "@/components/chat/composer/agent/composer-agent-context";
import { useComposer } from "@/components/chat/composer/frame/composer-context";
import { ComposerSchedule } from "@/components/chat/composer/schedule/composer-schedule";
import { ComposerSubmit } from "@/components/chat/composer/toolbar/composer-submit";
import { SendButton } from "@/components/chat/composer/toolbar/send-button";

export function ComposerSend() {
  const agent = useComposerAgentContext();
  const { actions, state } = useComposer();
  if (startingAgent(agent)) {
    return (
      <SendButton
        keys="enter"
        label="Start"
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
