import { ComposeDraftId, DraftId } from "@avazal/schema/mail-ai";
import { Schema } from "effect";

export const draftSourceId = Schema.decodeUnknownOption(DraftId);
export const composeSourceId = Schema.decodeUnknownOption(ComposeDraftId);
