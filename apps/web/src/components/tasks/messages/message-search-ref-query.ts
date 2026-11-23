import { RemoteMessageHit } from "@avazal/schema/chat/api/search";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { queryOptions } from "@tanstack/react-query";
import { Schema } from "effect";
import { workspacePath } from "@/chat/api/chat-http";
import { chatKeys } from "@/chat/data/chat-keys";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { requestJson } from "@/lib/network/api";

export const messageSearchRefQuery = (
  workspaceId: ChatWorkspaceId | null,
  url: string
) =>
  queryOptions({
    queryKey: chatKeys.search(workspaceId, "message-ref", url),
    queryFn: ({ signal }) => {
      if (workspaceId === null) {
        throw new Error("Choose a workspace to load this message");
      }
      return requestJson(
        Schema.NullOr(RemoteMessageHit),
        `${workspacePath(workspaceId)}/message-ref?${new URLSearchParams({ url })}`,
        { signal, cache: "no-store" }
      );
    },
    enabled: workspaceId !== null,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: "always",
    retry: false,
    meta: INLINE_ERRORS,
  });
