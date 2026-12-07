import { createHash, randomBytes } from "node:crypto";
import { Clock, Context, Duration, Effect, Layer, Option } from "effect";
import { LedgerDatabase } from "../../../db/ledger-database";
import type { StoreUnavailable } from "../../../schema/errors";
import type { OrganizationId } from "../../../schema/ids";
import {
  disableInstall,
  dueShreds,
  type InstallFields,
  type InstallRoute,
  type InstallRow,
  type RouteQuery,
  readInstall,
  readInstallByWorkspace,
  routeInstall,
  upsertInstall,
} from "./install-repository";
import {
  consumeState,
  insertState,
  type StateGrant,
} from "./state-repository";

const STATE_LIFETIME = Duration.minutes(10);
const STATE_BYTES = 24;

const hashState = (state: string) =>
  createHash("sha256").update(state).digest("base64url");

export interface DueShred {
  readonly disabledAt: Date;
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
      fields: InstallFields
    ) => Effect.Effect<boolean, StoreUnavailable>;
    readonly disable: (
      orgId: string,
      sourceId: string,
      noticeSeconds: number
    ) => Effect.Effect<boolean, StoreUnavailable>;
    readonly dueShreds: (
      age: Duration.Duration
    ) => Effect.Effect<readonly DueShred[], StoreUnavailable>;
    readonly issueState: (
      orgId: string,
      grant: StateGrant
    ) => Effect.Effect<string, StoreUnavailable>;
    readonly consumeState: (
      state: string
    ) => Effect.Effect<
      Option.Option<StateGrant & { readonly orgId: OrganizationId }>,
      StoreUnavailable
    >;
  }
>() {}

const now = Effect.map(Clock.currentTimeMillis, (millis) => new Date(millis));

export const SlackInstallsLive = Layer.effect(
  SlackInstalls,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;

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

      save: (orgId, sourceId, fields) =>
        Effect.flatMap(now, (at) =>
          upsertInstall(db, orgId, sourceId, fields, at)
        ).pipe(Effect.withSpan("SlackInstalls.save")),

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
            disabledAt: row.disabled_at,
          }));
        }).pipe(Effect.withSpan("SlackInstalls.dueShreds")),

      issueState: (orgId, grant) =>
        Effect.gen(function* () {
          const at = yield* now;
          const state = randomBytes(STATE_BYTES).toString("base64url");
          yield* insertState(
            db,
            orgId,
            grant,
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
            bot: row.bot,
          }));
        }).pipe(Effect.withSpan("SlackInstalls.consumeState")),
    });
  })
);
