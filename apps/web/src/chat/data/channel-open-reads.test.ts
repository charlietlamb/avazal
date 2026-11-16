import { describe, expect, test } from "bun:test";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import { scheduledQuery } from "@/chat/data/chat-queries";
import { conversationMembersQuery } from "@/chat/directory/directory-queries";
import type { AppErrorTag } from "@/errors/app-error";
import { ApiError } from "@/lib/network/api";
import { makeQueryClient } from "@/lib/network/make-query-client";

const WORKSPACE = "chws_1" as ChatWorkspaceId;
const CONVERSATION = "chcv_1" as ConversationId;

const slackBusy = () =>
  Promise.reject(
    new ApiError("/v1/chat", 422, {
      _tag: "ChatRejected",
      reason: "Slack is busy. Try again in 11s",
    })
  );

const toastsFrom = async (
  fetch: (client: ReturnType<typeof makeQueryClient>) => Promise<unknown>
) => {
  const toasts: AppErrorTag[] = [];
  const client = makeQueryClient({
    rules: [],
    toasts: {
      appError: (error) => toasts.push(error._tag),
      present: () => undefined,
    },
  });
  await fetch(client).catch(() => undefined);
  return toasts;
};

describe("reads that run when a channel opens", () => {
  test("a busy Slack refusing the scheduled list shows no toast", async () => {
    expect(
      await toastsFrom((client) =>
        client.fetchQuery(scheduledQuery(WORKSPACE, slackBusy))
      )
    ).toEqual([]);
  });

  test("a busy Slack refusing the channel members shows no toast", async () => {
    expect(
      await toastsFrom((client) =>
        client.fetchQuery(
          conversationMembersQuery(
            { fetchConversationMembers: slackBusy },
            WORKSPACE,
            CONVERSATION
          )
        )
      )
    ).toEqual([]);
  });
});
