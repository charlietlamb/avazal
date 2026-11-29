import { ExternalId } from "@avazal/schema/chat/ids";
import { Option } from "effect";

export const teamIconUrl = (
  icon: Readonly<Record<string, unknown>> | undefined
) => {
  const url = icon?.image_132 ?? icon?.image_88 ?? icon?.image_68;
  return typeof url === "string" && icon?.image_default !== true ? url : null;
};

export const connectionOf = (authAccountId: string) => {
  const [team, user, ...rest] = authAccountId.split(":");
  return team && user && rest.length === 0
    ? Option.some({
        workspaceExternalId: ExternalId.make(team),
        memberId: ExternalId.make(user),
      })
    : Option.none();
};
