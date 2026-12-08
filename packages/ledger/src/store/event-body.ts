import type { KeyScope } from "@avazal/crypto/scopes/scope";
import { Cipher, type Opened } from "@avazal/crypto/sealing/cipher";
import { Effect, Either, Option, Schema } from "effect";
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

export interface SealedBody {
  readonly body: Uint8Array;
  readonly id: string;
  readonly org_id: string;
}

const decodeBody = Schema.decodeEither(BodyJson);

const bodyOf = (opened: Opened) =>
  Either.match(opened, {
    onLeft: (error) =>
      error._tag === "KeyDestroyed" ? Effect.succeedNone : Effect.die(error),
    onRight: (bytes) =>
      Either.match(decodeBody(decoder.decode(bytes)), {
        onLeft: Effect.die,
        onRight: (body) => Effect.succeed(Option.some(withWebUrl(body))),
      }),
  });

export const openBodies = (rows: readonly SealedBody[]) =>
  Effect.flatMap(Cipher, (cipher) =>
    cipher.openAll(
      rows.map((row) => ({ aad: aadOf(row.org_id, row.id), sealed: row.body }))
    )
  ).pipe(Effect.orDie, Effect.flatMap(Effect.forEach(bodyOf)));

export const openBody = (orgId: string, eventId: string, sealed: Uint8Array) =>
  Effect.map(
    openBodies([{ org_id: orgId, id: eventId, body: sealed }]),
    (bodies) => bodies[0] ?? Option.none<EventBody>()
  );
