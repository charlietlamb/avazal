import type { Level } from "@avazal/schema/access/level";
import type { GuardedKind, RefOf } from "@avazal/schema/access/object-ref";
import type { Member, OrganizationId } from "@avazal/schema/principal";
import type { SQL, SQLWrapper } from "drizzle-orm";
import { Context, type Effect, type Option } from "effect";

export type NativeLevels = { readonly [L in Level]?: SQL };

export interface Located {
  readonly organizationId: OrganizationId;
}

export interface ObjectPolicy<K extends GuardedKind> {
  readonly live: (id: SQLWrapper) => SQL;
  readonly locate: (ref: RefOf<K>) => Effect.Effect<Option.Option<Located>>;
  readonly native: (member: Member, id: SQLWrapper) => NativeLevels;
}

export type Policies = { readonly [K in GuardedKind]: ObjectPolicy<K> };

export class ObjectPolicies extends Context.Tag(
  "@avazal/access/ObjectPolicies"
)<ObjectPolicies, Policies>() {}
