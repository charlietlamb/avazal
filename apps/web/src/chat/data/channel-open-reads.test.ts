import { afterEach, describe, expect, spyOn, test } from "bun:test";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import { scheduledQuery } from "@/chat/data/chat-queries";
import { conversationMembersQuery } from "@/chat/directory/directory-queries";
import { fileTextQuery } from "@/chat/media/file-text-query";
import type { AppErrorTag } from "@/errors/app-error";
import { ApiError } from "@/lib/network/api";
import { makeQueryClient } from "@/lib/network/make-query-client";
import { refOf, refQuery } from "@/objects/ref-queries";

const WORKSPACE = "chws_1" as ChatWorkspaceId;
const CONVERSATION = "chcv_1" as ConversationId;

const slackBusy = () =>
  Promise.reject(
    new ApiError("/v1/chat", 422, {
      _tag: "ChatRejected",
      reason: "Slack is busy. Try again in 11s",
    })
  );

const FILE = "/v1/chat/workspaces/chws_1/files/F1?variant=full";
const SLACK_REF = "https://acme.slack.com/archives/C1/p1700000000000100";

const slackRefuses = () =>
  spyOn(globalThis, "fetch").mockResolvedValue(
    Response.json(
      { _tag: "ChatRejected", reason: "Slack said not_visible" },
      { status: 422 }
    )
  );

afterEach(() => {
  (globalThis.fetch as unknown as { mockRestore?: () => void }).mockRestore?.();
});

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

  test("a snippet Slack won't hand over shows no toast", async () => {
    slackRefuses();
    expect(
      await toastsFrom((client) => client.fetchQuery(fileTextQuery(FILE, true)))
    ).toEqual([]);
  });

  test("a link pill that can't resolve shows no toast", async () => {
    slackRefuses();
    const ref = refOf(SLACK_REF);
    expect(ref).not.toBeNull();
    expect(
      await toastsFrom((client) =>
        ref === null
          ? Promise.resolve()
          : client.fetchQuery(refQuery(SLACK_REF, ref))
      )
    ).toEqual([]);
  });
});
