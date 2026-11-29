import { Database } from "@avazal/db/client";
import {
  type ActionOf,
  atLeast,
  Level,
  requiredLevel,
} from "@avazal/schema/access/level";
import type {
  GuardedKind,
  GuardedRef,
  IdOf,
} from "@avazal/schema/access/object-ref";
import {
  type OrgPermission,
  permits,
} from "@avazal/schema/access/org-permissions";
import type { Member, Principal } from "@avazal/schema/principal";
import { or, type SQL, type SQLWrapper, sql } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { NotPermitted, NotVisible } from "./domain/errors";
import { capFor, resolveLevel } from "./domain/resolve-level";
import { GrantLevels } from "./grant-levels";
import { type NativeLevels, ObjectPolicies } from "./policy";

export interface AccessShape {
  readonly level: (
    principal: Principal,
    ref: GuardedRef
  ) => Effect.Effect<Option.Option<Level>>;
  readonly levels: <K extends GuardedKind>(
    principal: Principal,
    kind: K,
    ids: readonly IdOf<K>[]
  ) => Effect.Effect<ReadonlyMap<IdOf<K>, Level>>;
  readonly permit: (
    member: Member,
    wanted: OrgPermission
  ) => Effect.Effect<void, NotPermitted>;
  readonly require: <R extends GuardedRef>(
    principal: Principal,
    action: ActionOf<R["_tag"]>,
    ref: R
  ) => Effect.Effect<Level, NotVisible | NotPermitted>;
  readonly where: (member: Member, kind: GuardedKind, id: SQLWrapper) => SQL;
}

export class Access extends Context.Tag("@avazal/access/Access")<
  Access,
  AccessShape
>() {}

const REF_ID = sql`refs.id`;
const NO_LEVEL = sql`null::text`;
const NEVER = sql`false`;

const decodeLevel = Schema.decodeUnknownOption(Level);

const nativeCase = (native: NativeLevels): SQL => {
  const branches = [...Level.literals].reverse().flatMap((level) => {
    const when = native[level];
    return when === undefined ? [] : [sql`when ${when} then ${level}`];
  });
  return branches.length === 0
    ? NO_LEVEL
    : sql`case ${sql.join(branches, sql` `)} end`;
};

const logScope = (principal: Principal) =>
  principal._tag === "Member"
    ? { organizationId: principal.organizationId }
    : { guestUserId: principal.userId };

interface LevelRow extends Record<string, unknown> {
  readonly granted: string | null;
  readonly id: string;
  readonly native: string | null;
}

export const makeAccess = Effect.gen(function* () {
  const db = yield* Database;
  const policies = yield* ObjectPolicies;
  const grants = yield* GrantLevels;

  const where = (member: Member, kind: GuardedKind, id: SQLWrapper): SQL => {
    if (Option.isNone(capFor(member, kind))) {
      return NEVER;
    }
    const policy = policies[kind];
    return (
      or(
        ...Object.values(policy.native(member, id)),
        sql`(${policy.live(id)} and ${grants.level(member, kind, id)} is not null)`
      ) ?? NEVER
    );
  };

  const levels = Effect.fn("Access.levels")(
    function* <K extends GuardedKind>(
      principal: Principal,
      kind: K,
      ids: readonly IdOf<K>[]
    ) {
      const cap = capFor(principal, kind);
      if (ids.length === 0 || Option.isNone(cap)) {
        return new Map<IdOf<K>, Level>();
      }
      const policy = policies[kind];
      const native =
        principal._tag === "Member"
          ? nativeCase(policy.native(principal, REF_ID))
          : NO_LEVEL;
      const list = sql.join(
        ids.map((id) => sql`${id}`),
        sql`, `
      );
      const { rows } = yield* Effect.promise(() =>
        db.execute<LevelRow>(
          sql`select refs.id, ${native} as native, case when ${policy.live(REF_ID)} then ${grants.level(principal, kind, REF_ID)} end as granted from unnest(array[${list}]::text[]) as refs(id)`
        )
      );
      const byId = new Map(ids.map((id) => [String(id), id] as const));
      return new Map(
        rows.flatMap((row) => {
          const id = byId.get(row.id);
          const level = resolveLevel(
            {
              native: decodeLevel(row.native),
              granted: decodeLevel(row.granted),
            },
            cap
          );
          return id === undefined || Option.isNone(level)
            ? []
            : [[id, level.value] as const];
        })
      );
    },
    (effect, principal) => Effect.annotateLogs(effect, logScope(principal))
  );

  const level = (principal: Principal, ref: GuardedRef) =>
    levels(principal, ref._tag, [ref.id]).pipe(
      Effect.map((found) => Option.fromNullable(found.get(ref.id))),
      Effect.withSpan("Access.level")
    );

  const require = Effect.fn("Access.require")(
    function* <R extends GuardedRef>(
      principal: Principal,
      action: ActionOf<R["_tag"]>,
      ref: R
    ) {
      const found = yield* level(principal, ref);
      if (Option.isNone(found)) {
        return yield* new NotVisible({ kind: ref._tag });
      }
      return atLeast(found.value, requiredLevel<R["_tag"]>(ref._tag, action))
        ? found.value
        : yield* new NotPermitted();
    },
    (effect, principal) => Effect.annotateLogs(effect, logScope(principal))
  );

  const permit = Effect.fn("Access.permit")(
    function* (member: Member, wanted: OrgPermission) {
      if (!permits(member.role, wanted)) {
        return yield* new NotPermitted();
      }
    },
    (effect, member) =>
      Effect.annotateLogs(effect, { organizationId: member.organizationId })
  );

  return { where, levels, level, require, permit } satisfies AccessShape;
});

export const AccessLive = Layer.effect(Access, makeAccess);
