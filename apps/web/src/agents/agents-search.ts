import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { Option, Schema } from "effect";

const decode = Schema.decodeUnknownOption(AgentRunId);
const decodeAgent = Schema.decodeUnknownOption(Schema.NonEmptyString);

interface AgentsSearch {
  readonly agent?: string | undefined;
  readonly run?: AgentRunId | undefined;
}

export const validateAgentsSearch = (
  search: Record<string, unknown>
): AgentsSearch => ({
  agent: Option.getOrUndefined(decodeAgent(search.agent)),
  run: Option.getOrUndefined(decode(search.run)),
});
