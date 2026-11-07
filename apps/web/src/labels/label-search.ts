import { SmartLabelId } from "@avazal/schema/mail/ai";
import type { SearchSchemaInput } from "@tanstack/react-router";
import { Option, Schema } from "effect";
import type { LabelEditTarget } from "@/labels/label-settings-state";

export interface LabelSearch {
  readonly edit?: LabelEditTarget;
}

export interface LabelSearchInput extends SearchSchemaInput {
  readonly edit?: unknown;
}

const decodeLabelId = Schema.decodeUnknownOption(SmartLabelId);

const editTarget = (value: unknown): LabelEditTarget | undefined =>
  value === "new" ? "new" : Option.getOrUndefined(decodeLabelId(value));

export const validateLabelSearch = (search: LabelSearchInput): LabelSearch => {
  const edit = editTarget(search.edit);
  return edit ? { edit } : {};
};
