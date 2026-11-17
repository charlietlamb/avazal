import { Schema } from "effect";

export const LocalRunAccess = Schema.Literal("everyone", "chosen", "only_me");
export type LocalRunAccess = typeof LocalRunAccess.Type;

export const LocalRunSettings = Schema.Struct({
  access: Schema.optionalWith(LocalRunAccess, { default: () => "everyone" }),
  members: Schema.optionalWith(Schema.Array(Schema.String), {
    default: () => [],
  }),
});
export type LocalRunSettings = typeof LocalRunSettings.Type;

export const mayStartLocalRun = ({
  access,
  ownerId,
  requesterId,
  members,
}: {
  readonly access: LocalRunAccess;
  readonly ownerId: string;
  readonly requesterId: string;
  readonly members: readonly string[];
}) =>
  ownerId === requesterId ||
  access === "everyone" ||
  (access === "chosen" && members.includes(requesterId));
