import { Schema } from "effect";

export const LocalRunAccess = Schema.Literal("everyone", "only_me");
export type LocalRunAccess = typeof LocalRunAccess.Type;

export const LocalRunSettings = Schema.Struct({
  access: Schema.optionalWith(LocalRunAccess, { default: () => "everyone" }),
});
export type LocalRunSettings = typeof LocalRunSettings.Type;

export const mayStartLocalRun = ({
  access,
  ownerId,
  requesterId,
}: {
  readonly access: LocalRunAccess;
  readonly ownerId: string;
  readonly requesterId: string;
}) => ownerId === requesterId || access === "everyone";
