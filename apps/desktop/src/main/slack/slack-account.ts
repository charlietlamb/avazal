import type { SlackConnectionRef } from "@avazal/schema/chat-connection-ref";
import { sameSlackAccount } from "@avazal/slack/session-identity";
import { Effect } from "effect";
import type { SlackWeb } from "./web-api";

export const signedInAs = (
  web: typeof SlackWeb.Service,
  connection: SlackConnectionRef
) =>
  Effect.map(web.identity(connection.teamId), (auth) =>
    sameSlackAccount(auth, connection)
  );
