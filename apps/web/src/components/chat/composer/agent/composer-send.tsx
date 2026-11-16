import { useComposerAgentContext } from "@/components/chat/composer/agent/composer-agent-context";
import { ComposerAgentSubmit } from "@/components/chat/composer/agent/composer-agent-submit";
import { useComposer } from "@/components/chat/composer/frame/composer-context";
import { ComposerSchedule } from "@/components/chat/composer/schedule/composer-schedule";
import { ComposerSubmit } from "@/components/chat/composer/toolbar/composer-submit";

export function ComposerSend() {
  const agent = useComposerAgentContext();
  const { actions, state } = useComposer();
  if (agent?.state.active && agent.state.steering === undefined) {
    return (
      <ComposerAgentSubmit
        agent={agent}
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
