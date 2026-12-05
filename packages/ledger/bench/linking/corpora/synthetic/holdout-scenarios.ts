import { holdoutConversation } from "./holdout-conversation";
import { holdoutReal } from "./holdout-real";
import { holdoutWorkflow } from "./holdout-workflow";
import { scenarioCorpus } from "./scenarios";

export const makeHoldoutScenarioCorpus = () =>
  scenarioCorpus("holdout", {
    ...holdoutConversation,
    ...holdoutWorkflow,
    ...holdoutReal,
  });
