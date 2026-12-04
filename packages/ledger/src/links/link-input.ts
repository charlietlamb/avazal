import { Schema } from "effect";
import { LedgerEvent } from "../event";

export const LinkInput = LedgerEvent.pipe(
  Schema.pick(
    "id",
    "seq",
    "organizationId",
    "type",
    "subject",
    "actor",
    "occurredAt",
    "title",
    "text",
    "url",
    "data"
  )
);
export type LinkInput = typeof LinkInput.Type;
