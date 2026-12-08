import { expect, expectTypeOf, test } from "bun:test";
import { StepStarted } from "@avazal/harnesses/schema/harness-event";
import { JSONSchema, Schema } from "effect";
import { AgentIdentityId } from "../src/agents/identity";
import { AgentPrompt } from "../src/agents/inbox";
import { RoutableIdentity } from "../src/agents/route";
import { RunAnswer } from "../src/agents/runs/run";
import { CalendarEventView } from "../src/calendar/api";
import type { ChatWorkspaceId, ExternalId } from "../src/chat/ids";
import { ChatCanvasFrame } from "../src/chat/live-events";
import { LocalMcpClient, SlackHistoryRequest } from "../src/desktop/desktop";
import { ThreadMessage, ThreadRow } from "../src/mail/ai";
import { InboxMailbox } from "../src/mail/api/inbox";
import type { MailAccountId } from "../src/mail/events";
import { Agent, type UserId } from "../src/principal";
import { ChoiceOption, ListView, TaskField } from "../src/tasks/tasks";
import { WorkCompletionRequest } from "../src/tasks/work-completion";

test("decoded IDs distinguish domains without changing encoded string types", () => {
  expectTypeOf<RoutableIdentity["ownerUserId"]>().toEqualTypeOf<UserId>();
  expectTypeOf<AgentPrompt["workspaceId"]>().not.toEqualTypeOf<UserId>();
  expectTypeOf<ChatWorkspaceId>().toExtend<AgentPrompt["workspaceId"]>();
  expectTypeOf<AgentPrompt["workspaceId"]>().not.toExtend<ChatWorkspaceId>();
  expectTypeOf<MailAccountId>().toExtend<InboxMailbox["id"]>();
  expectTypeOf<ChatWorkspaceId>().not.toExtend<InboxMailbox["id"]>();
  expectTypeOf<typeof InboxMailbox.Encoded.id>().toEqualTypeOf<string>();
  expectTypeOf<
    typeof ChatCanvasFrame.Type.memberId
  >().toEqualTypeOf<ExternalId | null>();
});

test("legacy strings still decode and re-encode unchanged", () => {
  const legacy = ["", "legacy-key", "opaque\u0000text", "  not trimmed  "];
  const contract = Schema.Struct({
    account: InboxMailbox.fields.id,
    workspace: AgentPrompt.fields.workspaceId,
    owner: RoutableIdentity.fields.ownerUserId,
  });
  const decode = Schema.decodeUnknownSync(contract);
  const encode = Schema.encodeSync(contract);
  for (const raw of legacy) {
    const wire = { account: raw, workspace: raw, owner: raw };
    expect(encode(decode(wire))).toEqual(wire);
  }
  expect(JSONSchema.make(InboxMailbox.fields.id)).toEqual(
    JSONSchema.make(
      Schema.String.annotations({
        description: "A connected mailbox, the id from mailboxes_list.",
      })
    )
  );
});

test("nullable and optional IDs retain their original acceptance rules", () => {
  const wire: typeof ChatCanvasFrame.Encoded = {
    workspaceId: "chws_1",
    fileId: "",
    memberId: null,
  };
  const canvas = Schema.decodeUnknownSync(ChatCanvasFrame)(wire);
  expect(Schema.encodeSync(ChatCanvasFrame)(canvas)).toEqual(wire);
  const metadata = Agent.pick("identityId");
  const decode = Schema.decodeUnknownSync(metadata);
  const encode = Schema.encodeSync(metadata);
  expect(encode(decode({}))).toEqual({});
  expect(encode(decode({ identityId: "legacy-identity" }))).toEqual({
    identityId: "legacy-identity",
  });
  expect(Schema.is(metadata)({ identityId: " " })).toBe(false);
  expect(Schema.is(AgentIdentityId)("legacy-identity")).toBe(false);
});

test("wire IDs preserve legacy values without mixing domains", () => {
  const contract = Schema.Struct({
    workspaceId: SlackHistoryRequest.fields.workspaceId,
    identityId: LocalMcpClient.fields.identityId,
    eventId: CalendarEventView.fields.id,
    fieldId: TaskField.fields.id,
    viewId: ListView.fields.id,
    optionId: ChoiceOption.fields.id,
    threadId: ThreadRow.fields.id,
    messageId: ThreadMessage.fields.id,
    stepId: StepStarted.fields.stepId,
    questionId: RunAnswer.fields.questionId,
  });
  expectTypeOf<typeof contract.Type.fieldId>().not.toExtend<
    typeof contract.Type.optionId
  >();
  expectTypeOf<typeof contract.Type.threadId>().not.toExtend<
    typeof contract.Type.messageId
  >();
  expectTypeOf<typeof contract.Type.stepId>().not.toExtend<
    typeof contract.Type.questionId
  >();
  const wire: typeof contract.Encoded = {
    workspaceId: "workspace-legacy",
    identityId: "identity-legacy",
    eventId: "event-legacy",
    fieldId: "avz:local-field",
    viewId: "",
    optionId: "1",
    threadId: "thread-legacy",
    messageId: "pending:mout_1",
    stepId: "vendor:step",
    questionId: "aask_legacy",
  };
  expect(
    Schema.encodeSync(contract)(Schema.decodeUnknownSync(contract)(wire))
  ).toEqual(wire);
});

test("completion request and repair IDs retain UUID validation", () => {
  const contract = WorkCompletionRequest.pick("requestId", "repair");
  const requestId = "80af68c5-3a5e-4571-8805-6604ba754e41";
  const decode = Schema.decodeUnknownSync(contract);
  expect(Schema.encodeSync(contract)(decode({ requestId }))).toEqual({
    requestId,
  });
  expect(Schema.is(contract)({ requestId, repair: "legacy" })).toBe(false);
  expect(JSONSchema.make(WorkCompletionRequest.fields.requestId)).toEqual(
    JSONSchema.make(Schema.UUID)
  );
});
