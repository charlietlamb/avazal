import { Schema } from "effect";
import { ChatAccount, Workspace } from "../chat";

const ConnectionRow = Schema.Struct({
  workspace: Workspace.pick("id", "provider", "externalId"),
  account: ChatAccount.pick("memberId", "status"),
});

export const SlackConnectionRef = Schema.Struct({
  workspaceId: Workspace.fields.id,
  teamId: Workspace.fields.externalId,
  memberId: ChatAccount.fields.memberId,
});
export type SlackConnectionRef = typeof SlackConnectionRef.Type;

const decodeRows = Schema.decodeUnknownSync(Schema.Array(ConnectionRow));

export const activeSlackConnections = (
  json: unknown
): readonly SlackConnectionRef[] =>
  decodeRows(json).flatMap(({ workspace, account }) =>
    workspace.provider === "slack" && account.status === "active"
      ? [
          {
            workspaceId: workspace.id,
            teamId: workspace.externalId,
            memberId: account.memberId,
          },
        ]
      : []
  );
