import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { agentCredential } from "@avazal/db/schema";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type {
  ConnectCredential,
  CredentialStatus,
  CredentialView,
} from "@avazal/schema/agents/runs/credentials-api";
import {
  AgentRejected,
  CredentialNotFound,
  KeyNotRecognised,
} from "@avazal/schema/agents/runs/errors";
import { HarnessId, Target } from "@avazal/schema/agents/runs/harness";
import { AgentCredentialId } from "@avazal/schema/agents/runs/ids";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import type { Member } from "@avazal/schema/principal";
import { HttpClient } from "@effect/platform";
import { and, asc, eq, getTableColumns, or, type SQL, sql } from "drizzle-orm";
import {
  Array as Arr,
  Clock,
  Context,
  Effect,
  Layer,
  Option,
  Redacted,
  Schema,
} from "effect";
import type { HarnessClient } from "../harness/harness";
import type { HarnessError } from "../harness/harness-error";
import { Harnesses } from "../services/harnesses";
import { SealedCredentials } from "./sealed-rows";

export interface OpenedKey {
  readonly client: HarnessClient;
  readonly view: CredentialView;
}

export interface HarnessKeysShape {
  readonly connect: (
    member: Member,
    input: ConnectCredential
  ) => Effect.Effect<CredentialView, KeyNotRecognised | AgentRejected>;
  readonly list: (member: Member) => Effect.Effect<readonly CredentialView[]>;
  readonly mark: (id: string, status: CredentialStatus) => Effect.Effect<void>;
  readonly open: (
    organizationId: string,
    id: string
  ) => Effect.Effect<Option.Option<OpenedKey>>;
  readonly openAll: (
    holder: Holder,
    harness: HarnessId
  ) => Effect.Effect<readonly OpenedKey[]>;
  readonly remove: (
    member: Member,
    id: AgentCredentialId
  ) => Effect.Effect<void, CredentialNotFound>;
  readonly usable: (
    member: Member,
    id: AgentCredentialId
  ) => Effect.Effect<OpenedKey, CredentialNotFound>;
}

export class HarnessKeys extends Context.Tag("@avazal/agents/HarnessKeys")<
  HarnessKeys,
  HarnessKeysShape
>() {}

export const rejected = (error: HarnessError) =>
  new AgentRejected({ reason: error.reason, message: error.message });

const notFound = () =>
  new CredentialNotFound({ message: "No agent key with that id is yours." });

const decodeTargets = Schema.decodeUnknownOption(Schema.Array(Target));
const decodeHarness = Schema.decodeUnknownSync(HarnessId);

const { secret: _secret, ...listed } = getTableColumns(agentCredential);
type Listed = Omit<typeof agentCredential.$inferSelect, "secret">;

const viewOf = (row: Listed, userId: string): CredentialView => ({
  id: row.id as AgentCredentialId,
  harness: decodeHarness(row.harness),
  label: row.label,
  principal: row.principal,
  hint: row.hint,
  shared: row.shared,
  mine: row.ownerUserId === userId,
  status: row.status === "broken" ? "broken" : "ok",
  targets: Option.getOrElse(decodeTargets(row.targets), () => []),
  createdAt: row.createdAt,
});

interface Holder {
  readonly organizationId: string;
  readonly userId: string;
}

const visibleTo = (member: Holder) =>
  and(
    eq(agentCredential.organizationId, member.organizationId),
    or(
      eq(agentCredential.ownerUserId, member.userId),
      eq(agentCredential.shared, true)
    )
  );

const HINT_LENGTH = 4;
const MAX_OPEN = 20;

export const HarnessKeysLive = Layer.effect(
  HarnessKeys,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const harnesses = yield* Harnesses;
    const http = yield* HttpClient.HttpClient;
    const now = Effect.map(Clock.currentTimeMillis, (ms) => new Date(ms));

    const select = (where: SQL | undefined) =>
      Effect.promise(() =>
        db
          .select(listed)
          .from(agentCredential)
          .where(where)
          .orderBy(asc(agentCredential.createdAt))
      );

    const clientFor = (harness: HarnessId, key: string) =>
      Option.match(harnesses.get(harness), {
        onNone: () => Effect.die(new Error(`harness ${harness} is off`)),
        onSome: (found) =>
          found
            .connect(Redacted.make(key))
            .pipe(Effect.provideService(HttpClient.HttpClient, http)),
      });

    const openRows = (
      organizationId: string,
      where: SQL | undefined,
      limit: number,
      first: readonly SQL[] = []
    ) =>
      Effect.promise(() =>
        db
          .select()
          .from(agentCredential)
          .where(and(eq(agentCredential.organizationId, organizationId), where))
          .orderBy(...first, asc(agentCredential.createdAt))
          .limit(limit)
      ).pipe(
        Effect.flatMap((rows) => sealed.open(SealedCredentials, rows)),
        Effect.flatMap((rows) =>
          Effect.forEach(rows, (row) =>
            Effect.map(
              clientFor(decodeHarness(row.harness), row.secret),
              (client): OpenedKey => ({
                view: viewOf(row, row.ownerUserId),
                client,
              })
            )
          )
        )
      );

    const openRow = (organizationId: string, where: SQL | undefined) =>
      Effect.map(openRows(organizationId, where, 1), Arr.head);

    const connect = Effect.fn("HarnessKeys.connect")(function* (
      member: Member,
      input: ConnectCredential
    ) {
      const harness = yield* Option.match(harnesses.recognise(input.key), {
        onNone: () =>
          Effect.fail(
            new KeyNotRecognised({
              message:
                "That key is not a Capy, Devin or Claude key. Check you copied the whole key.",
            })
          ),
        onSome: Effect.succeed,
      });
      const client = yield* clientFor(harness.id, input.key);
      const probe = yield* Effect.mapError(client.probe, rejected);
      const id = yield* makeBrandedId(AgentCredentialId, "acred");
      const at = yield* now;
      const row = {
        id,
        organizationId: member.organizationId,
        ownerUserId: member.userId,
        harness: harness.id,
        label: HARNESS_INFO[harness.id].name,
        principal: probe.principal,
        hint: `••••${input.key.slice(-HINT_LENGTH)}`,
        shared: input.shared,
        status: "ok",
        targets: probe.targets,
        createdAt: at,
        updatedAt: at,
      };
      const [sealedRow] = yield* sealed.seal(SealedCredentials, [
        { ...row, secret: input.key },
      ]);
      if (sealedRow === undefined) {
        return yield* Effect.die(new Error("sealing returned no row"));
      }
      yield* Effect.promise(() => db.insert(agentCredential).values(sealedRow));
      return viewOf(row, member.userId);
    });

    return HarnessKeys.of({
      list: (member) =>
        select(visibleTo(member)).pipe(
          Effect.map(Arr.map((row) => viewOf(row, member.userId))),
          Effect.withSpan("HarnessKeys.list")
        ),
      connect,
      remove: (member, id) =>
        Effect.promise(() =>
          db
            .delete(agentCredential)
            .where(
              and(
                eq(agentCredential.organizationId, member.organizationId),
                eq(agentCredential.ownerUserId, member.userId),
                eq(agentCredential.id, id)
              )
            )
            .returning({ id: agentCredential.id })
        ).pipe(
          Effect.filterOrFail(Arr.isNonEmptyReadonlyArray, notFound),
          Effect.asVoid,
          Effect.withSpan("HarnessKeys.remove")
        ),
      usable: (member, id) =>
        openRow(
          member.organizationId,
          and(eq(agentCredential.id, id), visibleTo(member))
        ).pipe(
          Effect.flatMap(
            Option.match({
              onNone: () => Effect.fail(notFound()),
              onSome: Effect.succeed,
            })
          ),
          Effect.withSpan("HarnessKeys.usable")
        ),
      openAll: (holder, harness) =>
        openRows(
          holder.organizationId,
          and(
            visibleTo(holder),
            eq(agentCredential.harness, harness),
            eq(agentCredential.status, "ok")
          ),
          MAX_OPEN,
          [sql`${agentCredential.ownerUserId} = ${holder.userId} desc`]
        ).pipe(Effect.withSpan("HarnessKeys.openAll")),
      open: (organizationId, id) =>
        openRow(organizationId, eq(agentCredential.id, id)).pipe(
          Effect.withSpan("HarnessKeys.open")
        ),
      mark: (id, status) =>
        Effect.flatMap(now, (at) =>
          Effect.promise(() =>
            db
              .update(agentCredential)
              .set({ status, updatedAt: at })
              .where(eq(agentCredential.id, id))
          )
        ).pipe(Effect.asVoid, Effect.withSpan("HarnessKeys.mark")),
    });
  })
);
