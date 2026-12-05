import { Schema } from "effect";
import { versionHash } from "../../store/event-version";
import { candidateStage } from "./candidate-stage";
import { LinkModel } from "./link-model";

const encode = Schema.encodeSync(LinkModel);

export const populationHash = (model: LinkModel) => {
  const { version: _, rules, ...rows } = encode(model);
  return versionHash({
    ...rows,
    rules: rules.map(({ receipts: __, ...rule }) => rule),
    candidateStage,
  }).toString("hex");
};
