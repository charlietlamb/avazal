import { createHash, randomBytes } from "node:crypto";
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
import type { OrganizationId } from "../../../schema/ids";
import { makeStoreMethods } from "../../../store/store-methods";
import {
  disableInstall,
  dueShreds,
  type InstallFields,
  type InstallRoute,
  type InstallRow,
  markShredded,
  type RouteQuery,
  readInstall,
  readInstallByWorkspace,
  routeInstall,
  upsertInstall,
} from "./install-repository";
import { consumeState, insertState } from "./state-repository";

const STATE_LIFETIME = Duration.minutes(10);
const STATE_BYTES = 24;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const aadOf = (orgId: string, sourceId: string) =>
  `ledger.slack_installs:${orgId}:${sourceId}`;

const hashState = (state: string) =>
  createHash("sha256").update(state).digest("base64url");

export interface InstallInput extends Omit<InstallFields, "botToken"> {
  readonly botToken: Redacted.Redacted;
}

export interface DueShred {
  readonly orgId: string;
  readonly sourceId: string;
}

export class SlackInstalls extends Context.Tag("@avazal/ledger/SlackInstalls")<
  SlackInstalls,
  {
    readonly route: (
      query: RouteQuery
    ) => Effect.Effect<Option.Option<InstallRoute>, StoreUnavailable>;
    readonly read: (
      orgId: string,
      sourceId: string
    ) => Effect.Effect<Option.Option<InstallRow>, StoreUnavailable>;
    readonly owner: (
      workspaceKey: string
    ) => Effect.Effect<Option.Option<InstallRow>, StoreUnavailable>;
    readonly save: (
      orgId: string,
      sourceId: string,
      input: InstallInput
    ) => Effect.Effect<void, StoreUnavailable>;
    readonly token: (
      orgId: string,
      sourceId: string
    ) => Effect.Effect<Option.Option<Redacted.Redacted>, StoreUnavailable>;
    readonly disable: (
      orgId: string,
      sourceId: string,
      noticeSeconds: number
    ) => Effect.Effect<boolean, StoreUnavailable>;
    readonly dueShreds: (
      age: Duration.Duration
    ) => Effect.Effect<readonly DueShred[], StoreUnavailable>;
    readonly markShredded: (
      orgId: string,
      sourceId: string
    ) => Effect.Effect<void, StoreUnavailable>;
    readonly issueState: (
      orgId: string,
      adminId: string
    ) => Effect.Effect<string, StoreUnavailable>;
    readonly consumeState: (state: string) => Effect.Effect<
      Option.Option<{
        readonly orgId: OrganizationId;
        readonly adminId: string;
      }>,
      StoreUnavailable
    >;
  }
>() {}

const now = Effect.map(Clock.currentTimeMillis, (millis) => new Date(millis));

export const SlackInstallsLive = Layer.effect(
  SlackInstalls,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const keyring = yield* Keyring;
    const { forOrg } = yield* makeStoreMethods("SlackInstalls");

    const sealToken = (orgId: string, sourceId: string, token: string) =>
      Effect.gen(function* () {
        const scope = ledgerScope(orgId, sourceId);
        yield* keyring.create(scope);
        const cipher = yield* Cipher;
        return yield* cipher.seal(
          scope,
          aadOf(orgId, sourceId),
          encoder.encode(token)
        );
      }).pipe(Effect.orDie);

    return SlackInstalls.of({
      route: (query) =>
        routeInstall(db, query).pipe(Effect.withSpan("SlackInstalls.route")),

      read: (orgId, sourceId) =>
        readInstall(db, orgId, sourceId).pipe(
          Effect.withSpan("SlackInstalls.read")
        ),

      owner: (workspaceKey) =>
        readInstallByWorkspace(db, workspaceKey).pipe(
          Effect.withSpan("SlackInstalls.owner")
        ),

      save: (orgId, sourceId, input) =>
        forOrg(
          "save",
          orgId
        )(
          Effect.gen(function* () {
            const botToken = yield* sealToken(
              orgId,
              sourceId,
              Redacted.value(input.botToken)
            );
            yield* upsertInstall(
              db,
              orgId,
              sourceId,
              { ...input, botToken },
              yield* now
            );
          })
        ),

      token: (orgId, sourceId) =>
        forOrg(
          "token",
          orgId
        )(
          Effect.gen(function* () {
            const install = yield* readInstall(db, orgId, sourceId);
            const sealed = Option.flatMapNullable(
              install,
              (row) => row.bot_token
            );
            if (Option.isNone(sealed)) {
              return Option.none<Redacted.Redacted>();
            }
            const cipher = yield* Cipher;
            const bytes = yield* cipher
              .open(aadOf(orgId, sourceId), sealed.value)
              .pipe(Effect.orDie);
            return Option.some(Redacted.make(decoder.decode(bytes)));
          })
        ),

      disable: (orgId, sourceId, noticeSeconds) =>
        Effect.gen(function* () {
          return yield* disableInstall(
            db,
            orgId,
            sourceId,
            new Date(noticeSeconds * 1000),
            yield* now
          );
        }).pipe(Effect.withSpan("SlackInstalls.disable")),

      dueShreds: (age) =>
        Effect.gen(function* () {
          const at = yield* now;
          const rows = yield* dueShreds(
            db,
            new Date(at.getTime() - Duration.toMillis(age))
          );
          return rows.map((row) => ({
            orgId: row.org_id,
            sourceId: row.source_id,
          }));
        }).pipe(Effect.withSpan("SlackInstalls.dueShreds")),

      markShredded: (orgId, sourceId) =>
        Effect.flatMap(now, (at) => markShredded(db, orgId, sourceId, at)).pipe(
          Effect.asVoid,
          Effect.withSpan("SlackInstalls.markShredded")
        ),

      issueState: (orgId, adminId) =>
        Effect.gen(function* () {
          const at = yield* now;
          const state = randomBytes(STATE_BYTES).toString("base64url");
          yield* insertState(
            db,
            orgId,
            adminId,
            hashState(state),
            at,
            new Date(at.getTime() + Duration.toMillis(STATE_LIFETIME))
          );
          return state;
        }).pipe(Effect.withSpan("SlackInstalls.issueState")),

      consumeState: (state) =>
        Effect.gen(function* () {
          const rows = yield* consumeState(db, hashState(state), yield* now);
          return Option.map(Option.fromNullable(rows[0]), (row) => ({
            orgId: row.org_id,
            adminId: row.admin_id,
          }));
        }).pipe(Effect.withSpan("SlackInstalls.consumeState")),
    });
  })
);
