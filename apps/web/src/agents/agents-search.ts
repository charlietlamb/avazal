import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { Option, Schema } from "effect";

const decode = Schema.decodeUnknownOption(AgentRunId);

export const validateAgentsSearch = (search: Record<string, unknown>) => ({
  run: Option.getOrUndefined(decode(search.run)),
});
