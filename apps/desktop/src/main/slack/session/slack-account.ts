import type { SlackConnectionRef } from "@avazal/schema/chat/connections/connection-ref";
import { sameSlackAccount } from "@avazal/slack/auth/session-identity";
import { Effect } from "effect";
import type { SlackWeb } from "../transport/web-api";

export const signedInAs = (
  web: typeof SlackWeb.Service,
  connection: SlackConnectionRef
) =>
  Effect.map(web.identity(connection.teamId), (auth) =>
    sameSlackAccount(auth, connection)
  );
