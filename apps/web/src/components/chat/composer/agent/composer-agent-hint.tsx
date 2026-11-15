import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { AgentKey } from "@/components/chat/composer/agent/agent-key";
import {
  type ComposerAgentValue,
  useComposerAgentContext,
} from "@/components/chat/composer/agent/composer-agent-context";

function Hints({ agent }: { readonly agent: ComposerAgentValue }) {
  const { active, keys, selected, steering } = agent.state;
  if (keys === "targets") {
    return <AgentKey keys="←">agents</AgentKey>;
  }
  if (keys === "picking") {
    return <AgentKey keys="⇧⇥">next</AgentKey>;
  }
  if (!active) {
    return (
      <AgentKey keys="⇥">
        {steering === undefined
          ? "agent mode"
          : `reply to ${HARNESS_INFO[steering.harness].name}`}
      </AgentKey>
    );
  }
  if (steering !== undefined) {
    return null;
  }
  return (
    <>
      <span className="min-w-0 truncate text-ink-subtle text-xs">
        {selected?.target?.label ?? "Agent mode"} · posts as you
      </span>
      <AgentKey keys="⇥">message</AgentKey>
      <AgentKey keys="⇧⇥">agent</AgentKey>
    </>
  );
}

export function ComposerAgentHint() {
  const agent = useComposerAgentContext();
  if (agent === null || agent.state.keys === "off") {
    return null;
  }
  return (
    <span className="flex min-w-0 shrink items-center justify-end gap-3 pr-2">
      <Hints agent={agent} />
    </span>
  );
}
