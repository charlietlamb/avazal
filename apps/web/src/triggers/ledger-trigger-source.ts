import type { TriggerSource } from "@avazal/schema/ambient/triggers/trigger";
import { slackChannelIdOf, viewChannelIdOf } from "@/triggers/ledger-channels";

const mapChannels =
  (idOf: (id: string) => string) =>
  (source: TriggerSource): TriggerSource =>
    source._tag === "Message"
      ? {
          ...source,
          conditions: source.conditions.map((condition) => {
            const { fieldId, op } = condition;
            return fieldId === "where" && op._tag === "Is"
              ? { fieldId, op: { ...op, values: op.values.map(idOf) } }
              : condition;
          }),
        }
      : source;

export const slackSourceOf = mapChannels(slackChannelIdOf);

export const viewSourceOf = mapChannels(viewChannelIdOf);
