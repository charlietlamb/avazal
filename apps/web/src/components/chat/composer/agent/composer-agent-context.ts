import { createContext, use } from "react";
import type {
  ComposerAgentActions,
  ComposerAgentState,
} from "@/agents/composer/use-composer-agent";

export interface ComposerAgentValue {
  readonly actions: ComposerAgentActions;
  readonly state: ComposerAgentState;
}

export const ComposerAgentContext = createContext<ComposerAgentValue | null>(
  null
);

export const useComposerAgentContext = () => use(ComposerAgentContext);

export const startingAgent = (agent: ComposerAgentValue | null) =>
  agent?.state.active === true && agent.state.steering === undefined;
