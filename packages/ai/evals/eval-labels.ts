import { join } from "node:path";
import { SmartLabelId } from "@avazal/schema/mail/ai";
import { Effect, Schema } from "effect";
import type { AskedLabel } from "../src/domain/labels/label-questions";
import { EvalLabel } from "./classify-case";
import { readJson } from "./load-cases";

export type LabelSetName = "labels-standard" | "labels-extended";

export interface EvalLabelSet {
  readonly labels: readonly AskedLabel[];
  readonly nameOf: (id: SmartLabelId) => string;
}

const decodeLabels = Schema.decodeUnknown(Schema.Array(EvalLabel));

const evalLabelId = (name: string) =>
  SmartLabelId.make(
    `slbl_eval_${name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`
  );

export const NO_LABELS: EvalLabelSet = { labels: [], nameOf: (id) => id };

export const loadLabelSet = (set: LabelSetName) =>
  readJson(join(import.meta.dir, "classify", `${set}.json`)).pipe(
    Effect.flatMap(decodeLabels),
    Effect.map((labels): EvalLabelSet => {
      const asked = labels.map((label) => ({
        id: evalLabelId(label.name),
        name: label.name,
        description: label.description,
      }));
      const names = new Map(asked.map((label) => [label.id, label.name]));
      return { labels: asked, nameOf: (id) => names.get(id) ?? id };
    }),
    Effect.orDie
  );
