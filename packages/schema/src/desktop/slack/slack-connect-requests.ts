import { Schema } from "effect";
import { ConnectInvitation } from "../../chat/connections/connect-invitation";
import { SlackFailure } from "./slack-failure";
import { WorkspaceTarget } from "./slack-target";

export class ReadConnectInvitations extends Schema.TaggedRequest<ReadConnectInvitations>()(
  "ReadConnectInvitations",
  {
    failure: SlackFailure,
    success: Schema.Array(ConnectInvitation),
    payload: WorkspaceTarget,
  }
) {}
