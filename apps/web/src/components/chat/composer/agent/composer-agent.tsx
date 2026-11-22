import {
  startingAgent,
  useComposerAgentContext,
} from "@/components/chat/composer/agent/composer-agent-context";
import { ComposerAgentPicks } from "@/components/chat/composer/agent/composer-agent-picks";

export function ComposerAgent() {
  const agent = useComposerAgentContext();
  if (agent === null || !startingAgent(agent)) {
    return null;
  }
  return <ComposerAgentPicks agent={agent} />;
}
