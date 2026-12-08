import type { KeyScope } from "@avazal/crypto/scopes/scope";
import { Cipher } from "@avazal/crypto/sealing/cipher";
import { Effect, Option, Schema } from "effect";
import { EventData } from "../schema/envelope";
import { Text } from "../schema/text";
import { WebUrl } from "../schema/web-url";
import { SlackTriggerMessage } from "./append-request";

export const EventBody = Schema.Struct({
  slackTriggerMessage: Schema.optional(SlackTriggerMessage),
  title: Text(300),
  text: Schema.optional(Text(65_536)),
  url: Schema.optional(Text(2048)),
  data: Schema.optional(EventData),
});
export type EventBody = typeof EventBody.Type;

const BodyJson = Schema.parseJson(EventBody);
const isWebUrl = Schema.is(WebUrl);

const withWebUrl = ({ url, ...body }: EventBody): EventBody =>
  url !== undefined && isWebUrl(url) ? { ...body, url } : body;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const aadOf = (orgId: string, eventId: string) =>
  `ledger.events:${orgId}:${eventId}`;

export const sealBody = (
  scope: KeyScope,
  orgId: string,
  eventId: string,
  body: EventBody
) =>
  Effect.flatMap(Cipher, (cipher) =>
    cipher.seal(
      scope,
      aadOf(orgId, eventId),
      encoder.encode(Schema.encodeSync(BodyJson)(body))
    )
  ).pipe(Effect.orDie);

export const openBody = (orgId: string, eventId: string, sealed: Uint8Array) =>
  Effect.flatMap(Cipher, (cipher) =>
    cipher.open(aadOf(orgId, eventId), sealed)
  ).pipe(
    Effect.map((bytes) => decoder.decode(bytes)),
    Effect.flatMap(Schema.decode(BodyJson)),
    Effect.map(withWebUrl),
    Effect.map(Option.some),
    Effect.catchTag("KeyDestroyed", () => Effect.succeedNone),
    Effect.orDie
  );
