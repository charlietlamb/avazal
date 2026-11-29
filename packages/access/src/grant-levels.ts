import type { GuardedKind } from "@avazal/schema/access/object-ref";
import type { Principal } from "@avazal/schema/principal";
import { type SQL, type SQLWrapper, sql } from "drizzle-orm";
import { Context, Layer } from "effect";

export interface GrantLevelsShape {
  readonly level: (
    principal: Principal,
    kind: GuardedKind,
    id: SQLWrapper
  ) => SQL;
}

export class GrantLevels extends Context.Tag("@avazal/access/GrantLevels")<
  GrantLevels,
  GrantLevelsShape
>() {}

export const NoGrantsLive = Layer.succeed(GrantLevels, {
  level: () => sql`null::text`,
});
