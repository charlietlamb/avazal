import { expect, test } from "bun:test";
import { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { followUpJobs } from "../../src/services/ingest/follow-up-jobs";

const workspaceId = ChatWorkspaceId.make("chws_autumn");
const channel = ExternalId.make("C0SHARED");

test("a roster refresh is queued apart from the follow-ups beside it", () => {
  expect(
    followUpJobs(workspaceId, [
      { _tag: "FetchConversation", conversationId: channel },
      { _tag: "FetchRoster", conversationId: channel },
    ])
  ).toEqual([
    {
      _tag: "ChatFollowUps",
      workspaceId,
      followUps: [{ _tag: "FetchConversation", conversationId: channel }],
    },
    {
      _tag: "ChatFollowUps",
      workspaceId,
      followUps: [{ _tag: "FetchRoster", conversationId: channel }],
    },
  ]);
});

test("follow-ups without a roster refresh stay in one job", () => {
  expect(
    followUpJobs(workspaceId, [
      { _tag: "FetchConversation", conversationId: channel },
      { _tag: "FetchUsergroups" },
    ])
  ).toEqual([
    {
      _tag: "ChatFollowUps",
      workspaceId,
      followUps: [
        { _tag: "FetchConversation", conversationId: channel },
        { _tag: "FetchUsergroups" },
      ],
    },
  ]);
});

test("no follow-ups queue no job", () => {
  expect(followUpJobs(workspaceId, [])).toEqual([]);
});
