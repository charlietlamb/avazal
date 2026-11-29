import type { MessageRef } from "@avazal/schema/ambient/classification";
import type { Shipment } from "@avazal/schema/assistant/shipment";
import { Match, Option, Schema } from "effect";

export const DraftRef = Schema.Struct({
  conversationId: Schema.String,
  messageId: Schema.String,
  shipment: Schema.String,
});
export type DraftRef = typeof DraftRef.Type;

const DRAFT_PREFIX = "chdr_";

const DraftIdBody = Schema.compose(
  Schema.StringFromBase64Url,
  Schema.parseJson(DraftRef)
);

const encodeBody = Schema.encodeSync(DraftIdBody);
const decodeBody = Schema.decodeUnknownOption(DraftIdBody);

export const draftIdOf = (ref: DraftRef) => `${DRAFT_PREFIX}${encodeBody(ref)}`;

export const draftRefOf = (draftId: string): Option.Option<DraftRef> =>
  draftId.startsWith(DRAFT_PREFIX)
    ? decodeBody(draftId.slice(DRAFT_PREFIX.length))
    : Option.none();

export const shipmentKey = Match.type<Shipment>().pipe(
  Match.tag("PullMerged", ({ repo, number }) => `pr:${repo}#${number}`),
  Match.tag("IssueClosed", ({ issueId }) => `issue:${issueId}`),
  Match.exhaustive
);

export const trackingKey = (ref: MessageRef) =>
  `${ref.conversationId}:${ref.id}`;
