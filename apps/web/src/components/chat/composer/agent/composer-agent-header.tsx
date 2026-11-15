import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { AgentMark } from "@/components/agents/agent-mark";
import { AgentKey } from "@/components/chat/composer/agent/agent-key";
import { useComposerAgentContext } from "@/components/chat/composer/agent/composer-agent-context";
import { ComposerHeader } from "@/components/chat/composer/frame/composer-header";

export function ComposerAgentHeader() {
  const agent = useComposerAgentContext();
  const run = agent?.state.active ? agent.state.steering : undefined;
  if (run === undefined) {
    return null;
  }
  return (
    <ComposerHeader className="fade-in-0 animate-in duration-150">
      <AgentMark harness={run.harness} />
      <span className="min-w-0 flex-1 truncate font-medium text-ink">
        Reply to {HARNESS_INFO[run.harness].name}
      </span>
      <AgentKey keys="⇥">people</AgentKey>
    </ComposerHeader>
  );
}
