import { useComposerAgentContext } from "@/components/chat/composer/agent/composer-agent-context";
import { ComposerAgentSubmit } from "@/components/chat/composer/agent/composer-agent-submit";
import { ComposerSchedule } from "@/components/chat/composer/schedule/composer-schedule";
import { ComposerSubmit } from "@/components/chat/composer/toolbar/composer-submit";

export function ComposerSend() {
  const agent = useComposerAgentContext();
  if (agent?.state.active && agent.state.steering === undefined) {
    return <ComposerAgentSubmit agent={agent} />;
  }
  return (
    <ComposerSubmit>
      <ComposerSchedule />
    </ComposerSubmit>
  );
}
