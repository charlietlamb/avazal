import { ChatFeaturedWorkflows } from "@avazal/chat-sync/chat-featured-workflows";
import {
  type FeaturedWorkflowCommand,
  FeaturedWorkflowList,
} from "@avazal/schema/chat-featured-workflows";
import type { ConversationId } from "@avazal/schema/chat-ids";
import type { OperationHeaders } from "@avazal/schema/chat-operation-result";
import { CurrentMember } from "@avazal/schema/principal";
import { Effect } from "effect";
import { answeredIn } from "./answered";
import { journaled } from "./operation";

interface ConversationPath {
  readonly path: { readonly conversationId: ConversationId };
}
const answered = answeredIn("ChatFeaturedWorkflowsApi");
const services = Effect.zip(ChatFeaturedWorkflows, CurrentMember);
export const chatFeaturedWorkflows = ({ path }: ConversationPath) =>
  answered(
    "list",
    Effect.flatMap(services, ([chat, session]) =>
      chat.list(session, path.conversationId)
    )
  );
export const chatMutateFeaturedWorkflows = ({
  path,
  payload,
  headers,
}: ConversationPath & {
  readonly payload: FeaturedWorkflowCommand;
  readonly headers?: OperationHeaders;
}) =>
  answered(
    "write",
    Effect.flatMap(services, ([chat, session]) =>
      journaled(
        session,
        path,
        headers,
        "featuredWorkflows",
        payload,
        FeaturedWorkflowList,
        chat.write(session, path.conversationId, payload)
      )
    )
  );
