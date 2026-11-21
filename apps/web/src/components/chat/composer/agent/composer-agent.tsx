import {
  startingAgent,
  useComposerAgentContext,
} from "@/components/chat/composer/agent/composer-agent-context";
import { ComposerAgentPicks } from "@/components/chat/composer/agent/composer-agent-picks";
import { ComposerAgentIcon } from "@/components/chat/composer/frame/composer-icons";
import { ComposerTool } from "@/components/chat/composer/toolbar/composer-tool";

export function ComposerAgent() {
  const agent = useComposerAgentContext();
  if (agent === null || agent.state.keys === "off") {
    return null;
  }
  return (
    <>
      <ComposerTool
        aria-keyshortcuts="Tab"
        aria-label="Agent mode"
        aria-pressed={agent.state.active}
        className="aria-pressed:bg-alpha-8 aria-pressed:text-ink"
        onClick={agent.actions.toggle}
      >
        <ComposerAgentIcon />
      </ComposerTool>
      {startingAgent(agent) ? <ComposerAgentPicks agent={agent} /> : null}
    </>
  );
}
