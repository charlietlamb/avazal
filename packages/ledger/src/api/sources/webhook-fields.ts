import type { Mapping } from "../../sources/generic/mapping";

const FIELD_LABELS = [
  ["type", "Type"],
  ["subject", "Subject"],
  ["title", "Title"],
  ["actor", "Actor"],
  ["text", "Text"],
  ["url", "URL"],
  ["occurredAt", "Occurred at"],
] as const satisfies readonly (readonly [keyof Mapping, string])[];

export const fieldsOf = (mapping: Mapping | undefined) =>
  mapping === undefined
    ? []
    : FIELD_LABELS.flatMap(([key, label]) => {
        const path = mapping[key];
        return path === undefined ? [] : [{ label, path }];
      });
