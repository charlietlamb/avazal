import type { Level } from "@avazal/schema/access/level";
import type { GuardedKind } from "@avazal/schema/access/object-ref";
import type { Member } from "@avazal/schema/principal";
import type { SQL, SQLWrapper } from "drizzle-orm";
import { Context } from "effect";

export type NativeLevels = { readonly [L in Level]?: SQL };

export interface ObjectPolicy<_K extends GuardedKind> {
  readonly live: (id: SQLWrapper) => SQL;
  readonly native: (member: Member, id: SQLWrapper) => NativeLevels;
  readonly organization: (id: SQLWrapper) => SQL;
}

export type Policies = { readonly [K in GuardedKind]: ObjectPolicy<K> };

export class ObjectPolicies extends Context.Tag(
  "@avazal/access/ObjectPolicies"
)<ObjectPolicies, Policies>() {}
