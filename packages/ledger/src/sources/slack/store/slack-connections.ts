import { Keyring } from "@avazal/crypto/keys/keyring";
import { ledgerScope } from "@avazal/crypto/scopes/scope";
import { Cipher } from "@avazal/crypto/sealing/cipher";
import {
  Clock,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  Redacted,
} from "effect";
import { LedgerDatabase } from "../../../db/ledger-database";
import type { StoreUnavailable } from "../../../schema/errors";
import { makeStoreMethods } from "../../../store/store-methods";
import {
  type ConnectionFields,
  changeMembership,
  channelsOf,
  connectedPeople,
  type DueSync,
  dueSyncs,
  type HolderPick,
  type Membership,
  type Revoked,
  readHolder,
  replaceMemberships,
  restrictChannel,
  revokeConnections,
  upsertConnection,
} from "./connection-repository";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const aadOf = (orgId: string, sourceId: string, slackUserId: string) =>
  `ledger.slack_connections:${orgId}:${sourceId}:${slackUserId}`;

export interface Holder {
  readonly bot: boolean;
  readonly slackUserId: string;
  readonly token: Redacted.Redacted;
}

type Done = Effect.Effect<void, StoreUnavailable>;

export class SlackConnections extends Context.Tag(
  "@avazal/ledger/SlackConnections"
)<
  SlackConnections,
  {
    readonly connect: (
      orgId: string,
      sourceId: string,
      fields: ConnectionFields,
      token: Redacted.Redacted
    ) => Done;
    readonly holder: (
      orgId: string,
      sourceId: string,
      pick: HolderPick
    ) => Effect.Effect<Option.Option<Holder>, StoreUnavailable>;
    readonly revoke: (
      orgId: string,
      sourceId: string,
      revoked: Revoked
    ) => Effect.Effect<boolean, StoreUnavailable>;
    readonly memberships: (
      orgId: string,
      sourceId: string,
      slackUserId: string,
      channels: readonly Membership[]
    ) => Done;
    readonly membership: (
      orgId: string,
      sourceId: string,
      change: {
        readonly channel: string;
        readonly joined: boolean;
        readonly users: readonly string[];
      }
    ) => Done;
    readonly restrict: (
      orgId: string,
      sourceId: string,
      channelId: string
    ) => Done;
    readonly channelsOf: (
      orgId: string,
      sourceId: string,
      userId: string
    ) => Effect.Effect<ReadonlySet<string>, StoreUnavailable>;
    readonly connectedPeople: (
      orgId: string
    ) => Effect.Effect<
      ReadonlyMap<string, readonly string[]>,
      StoreUnavailable
    >;
    readonly dueSyncs: (
      age: Duration.Duration,
      limit: number
    ) => Effect.Effect<readonly DueSync[], StoreUnavailable>;
  }
>() {}

const now = Effect.map(Clock.currentTimeMillis, (millis) => new Date(millis));

export const SlackConnectionsLive = Layer.effect(
  SlackConnections,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const keyring = yield* Keyring;
    const { forOrg } = yield* makeStoreMethods("SlackConnections");

    return SlackConnections.of({
      connect: (orgId, sourceId, fields, token) =>
        forOrg(
          "connect",
          orgId
        )(
          Effect.gen(function* () {
            const scope = ledgerScope(orgId, sourceId);
            yield* keyring.create(scope).pipe(Effect.orDie);
            const cipher = yield* Cipher;
            const sealed = yield* cipher
              .seal(
                scope,
                aadOf(orgId, sourceId, fields.slackUserId),
                encoder.encode(Redacted.value(token))
              )
              .pipe(Effect.orDie);
            yield* upsertConnection(
              db,
              orgId,
              sourceId,
              fields,
              sealed,
              yield* now
            );
          })
        ),

      holder: (orgId, sourceId, pick) =>
        forOrg(
          "holder",
          orgId
        )(
          Effect.gen(function* () {
            const row = yield* readHolder(db, orgId, sourceId, pick);
            if (Option.isNone(row)) {
              return Option.none<Holder>();
            }
            const cipher = yield* Cipher;
            const bytes = yield* cipher
              .open(
                aadOf(orgId, sourceId, row.value.slack_user_id),
                row.value.token
              )
              .pipe(Effect.orDie);
            return Option.some<Holder>({
              bot: row.value.bot,
              slackUserId: row.value.slack_user_id,
              token: Redacted.make(decoder.decode(bytes)),
            });
          })
        ),

      revoke: (orgId, sourceId, revoked) =>
        revokeConnections(db, orgId, sourceId, revoked).pipe(
          Effect.withSpan("SlackConnections.revoke")
        ),

      memberships: (orgId, sourceId, slackUserId, channels) =>
        Effect.flatMap(now, (at) =>
          replaceMemberships(db, orgId, sourceId, slackUserId, channels, at)
        ).pipe(Effect.asVoid, Effect.withSpan("SlackConnections.memberships")),

      membership: (orgId, sourceId, change) =>
        changeMembership(db, orgId, sourceId, change).pipe(
          Effect.asVoid,
          Effect.withSpan("SlackConnections.membership")
        ),

      restrict: (orgId, sourceId, channelId) =>
        restrictChannel(db, orgId, sourceId, channelId).pipe(
          Effect.asVoid,
          Effect.withSpan("SlackConnections.restrict")
        ),

      channelsOf: (orgId, sourceId, userId) =>
        channelsOf(db, orgId, sourceId, userId).pipe(
          Effect.map((rows) => new Set(rows.map((row) => row.channel_id))),
          Effect.withSpan("SlackConnections.channelsOf")
        ),

      connectedPeople: (orgId) =>
        connectedPeople(db, orgId).pipe(
          Effect.map((rows) => {
            const bySource = new Map<string, string[]>();
            for (const row of rows) {
              bySource.set(row.source_id, [
                ...(bySource.get(row.source_id) ?? []),
                row.person_id,
              ]);
            }
            return bySource;
          }),
          Effect.withSpan("SlackConnections.connectedPeople")
        ),

      dueSyncs: (age, limit) =>
        Effect.flatMap(now, (at) =>
          dueSyncs(db, new Date(at.getTime() - Duration.toMillis(age)), limit)
        ).pipe(Effect.withSpan("SlackConnections.dueSyncs")),
    });
  })
);
