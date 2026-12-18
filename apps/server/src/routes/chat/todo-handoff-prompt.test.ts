import { expect, test } from "bun:test";
import { toConversationId, toExternalId } from "@avazal/schema/chat/ids";
import {
  todoHandoffReference,
  todoInformLine,
  todoInformPreface,
  todoStartPrompt,
} from "./todo-handoff-prompt";

const todo = {
  conversationId: toConversationId("chcv_12345678"),
  fileId: toExternalId("F123"),
  itemId: toExternalId("REC456"),
};

test("hands off the public MCP item ID and a separate readable link", () => {
  const reference = todoHandoffReference(todo);
  expect(reference).toContain("Todo ID: chcv_12345678/F123/REC456");
  expect(reference).toContain("https://www.avazal.com/o/tsk_F123.REC456");
  expect(todoStartPrompt(todo)).toContain(reference);
});

test("Start carries the requester's instructions after the Todo reference", () => {
  expect(todoStartPrompt(todo, "Open a draft PR.\nAsk first.")).toContain(
    `${todoHandoffReference(todo)}\n\nYour requester's instructions for this Todo:\nOpen a draft PR.\nAsk first.\n\n`
  );
  expect(todoStartPrompt(todo)).not.toContain("requester's instructions");
});

test("Inform nests each Todo's instructions under its line", () => {
  expect(todoInformLine(todo, "Keep it small.\nNo merges.")).toBe(
    `- ${todoHandoffReference(todo)}\n  Your requester's instructions for this Todo:\n  Keep it small.\n  No merges.`
  );
  expect(todoInformLine(todo, null)).toBe(`- ${todoHandoffReference(todo)}`);
});

test("Inform permits only authorized reconciliation and does not start work", () => {
  expect(todoInformPreface).toContain("Do not begin work");
  expect(todoInformPreface).toContain(
    "Inform permits only authorized reconciliation of verified completed work and recording its evidence"
  );
});

test("Start checks prior completion and uses scoped progress guidance", () => {
  const prompt = todoStartPrompt(todo);
  expect(prompt).toContain("already complete before doing any work");
  expect(prompt).toContain("once work actually starts or resumes");
  expect(prompt).toContain("blocker and next action");
  expect(prompt).toContain("verify that the exact PR is merged");
});

test.each([
  todoInformPreface,
  todoStartPrompt(todo),
])("includes the existing MCP tools and a fallback for an unavailable write", (prompt) => {
  expect(prompt).toContain("https://docs.avazal.com/connect-mcp");
  expect(prompt).toContain("read (type: task) with the exact Todo ID");
  expect(prompt).toContain("read (type: list) with the returned list ID");
  expect(prompt).toContain("task (action: update), and only if authorized");
  expect(prompt).toContain("MCP is unavailable, access is read-only or denied");
  expect(prompt).toContain("report the proposed update");
});

test.each([
  todoInformPreface,
  todoStartPrompt(todo),
])("links the Todo's pull request without replacing an existing link", (prompt) => {
  expect(prompt).toContain(
    "If development is null, call task (action: update, development: the PR URL) once"
  );
  expect(prompt).toContain(
    "If development already points at that PR or its branch, leave it"
  );
  expect(prompt).toContain(
    "Never replace or unlink a different development link"
  );
});

test.each([
  todoInformPreface,
  todoStartPrompt(todo),
])("distinguishes local progress from authoritative completion", (prompt) => {
  expect(prompt).toContain(
    "For nonterminal progress, prefer a matching writable native status"
  );
  expect(prompt).toContain(
    "only if the list advertises it in progressStatuses"
  );
  expect(prompt).toContain("send status without done");
  expect(prompt).toContain(
    "send done: true without status only if the checkbox is writable, even when the list also has a native Status"
  );
  expect(prompt).toContain(
    "If the checkbox is read-only, report the proposed completion"
  );
  expect(prompt).toContain(
    "If there is no checkbox, use a matching writable native status in the done group"
  );
  expect(prompt).toContain("report completion only if done is true");
  expect(prompt).toContain("Re-read after writing to confirm what was saved");
  expect(prompt).toContain(
    "stop reconciliation rather than writing another field"
  );
});

test.each([
  todoInformPreface,
  todoStartPrompt(todo),
])("records qualifying completion evidence separately on the exact Todo", (prompt) => {
  expect(prompt).toContain(
    "its changes satisfy this Todo's acceptance criteria"
  );
  expect(prompt).toContain("confirm done: true by reading the exact Todo");
  expect(prompt).toContain(
    "If it already reads done: true, do not update it again"
  );
  expect(prompt).toContain(
    "read (type: comments, id: exact Todo ID) and follow nextCursor"
  );
  expect(prompt).toContain("do not post another");
  expect(prompt).toContain(
    "If nextCursor repeats any cursor already seen or otherwise fails to advance, stop pagination and treat the duplicate check as incomplete"
  );
  expect(prompt).toContain(
    "If you cannot finish checking for existing evidence, do not post; report evidence as unconfirmed"
  );
  expect(prompt).toContain(
    "only with comment permission, call comment (action: create, target: exact Todo ID, text: plain text) once"
  );
  expect(prompt).toContain(
    "direct merged PR URL, outcome, and material acceptance or verification details you actually confirmed"
  );
  expect(prompt).toContain("Do not change the description, human assignee");
  expect(prompt).toContain("write to linked Linear work");
  expect(prompt).toContain("returned comment ID and markdown or by reading");
  expect(prompt).toContain("do not retry the write blindly");
  expect(prompt).toContain("completion and comment outcomes separately");
});
