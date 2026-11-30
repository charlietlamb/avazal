import { Layer } from "effect";
import { DraftModelLive } from "../../src/services/drafts/draft-model";
import { TriggerDescriberLive } from "../../src/services/triggers/trigger-describer-live";
import { EvalKeysLive, EvalLookupsLive } from "./directory";

export const TriggerDescribeEvalLive = TriggerDescriberLive.pipe(
  Layer.provide(Layer.mergeAll(DraftModelLive, EvalKeysLive, EvalLookupsLive))
);
