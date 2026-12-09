import {
  RemoteMessagePage,
  RemoteMessageParams,
} from "@avazal/schema/chat/api/search";
import type { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { parseSlackLink } from "@avazal/schema/chat/slack/link";
import { queryOptions } from "@tanstack/react-query";
import { Data, Schema } from "effect";
import { chatKeys } from "@/chat/data/chat-keys";
import { ChatWorkspaceRequired } from "@/chat/workspace/chat-workspace-required";
import { MessageReferenceFailure } from "@/components/tasks/messages/message-reference-failure";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { requestJson } from "@/lib/network/api";

class MessageProviderUnavailable extends Data.TaggedError(
  "MessageProviderUnavailable"
)<{
  readonly message: string;
  readonly provider: Exclude<RemoteMessagePage["provider"], "searched">;
}> {
  constructor(provider: Exclude<RemoteMessagePage["provider"], "searched">) {
    super({
      provider,
      message: "Slack is busy or unavailable. Retry loading this message.",
    });
  }
}

export const messageSearchRefQuery = (
  workspaceId: ChatWorkspaceId | null,
  url: string,
  memberId: ExternalId | null
) =>
  queryOptions({
    queryKey: [...chatKeys.search(workspaceId, "message-ref", url), memberId],
    queryFn: async ({ signal }) => {
      if (workspaceId === null) {
        throw new ChatWorkspaceRequired("LoadMessage");
      }
      const link = parseSlackLink(url);
      if (link?.channel == null || link.message === null) {
        throw new MessageReferenceFailure("InvalidLink");
      }
      const params = Schema.decodeUnknownSync(RemoteMessageParams)({
        workspaceId,
        conversationId: link.channel,
        messageId: link.message,
        ...(link.thread === null ? {} : { threadRootId: link.thread }),
      });
      const page = await requestJson(
        RemoteMessagePage,
        `/v1/chat/search/message?${new URLSearchParams(params)}`,
        { signal, cache: "no-store" }
      );
      if (page.provider !== "searched") {
        throw new MessageProviderUnavailable(page.provider);
      }
      return page;
    },
    enabled: workspaceId !== null,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: "always",
    retry: false,
    meta: INLINE_ERRORS,
  });
