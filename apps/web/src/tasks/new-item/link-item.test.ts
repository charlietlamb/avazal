import { describe, expect, test } from "bun:test";
import { ConversationId } from "@avazal/schema/chat/ids";
import type { DocumentId } from "@avazal/schema/documents/documents";
import type { WorkItem } from "@avazal/schema/tasks/work";
import { EMPTY_DRAFT } from "@/tasks/new-item/item-draft";
import { linkItem } from "@/tasks/new-item/link-item";

const CONVERSATION = ConversationId.make("chcv_team");
const WORK = { id: "work-1" } as unknown as WorkItem;
const DRAFT = {
  ...EMPTY_DRAFT,
  documents: ["doc-1" as DocumentId, "doc-2" as DocumentId],
};

const recorder = (fail: string | null = null) => {
  const calls: string[] = [];
  const link = ((_id: unknown, _conversation: unknown, id: DocumentId) => {
    calls.push(id);
    return id === fail
      ? Promise.reject(new Error("Linking failed"))
      : Promise.resolve();
  }) as unknown as Parameters<typeof linkItem>[3];
  return { calls, link };
};

describe("linking a created item", () => {
  test("a plain item links nothing", async () => {
    const { calls, link } = recorder();
    expect(await linkItem(undefined, EMPTY_DRAFT, CONVERSATION, link)).toBe(
      true
    );
    expect(calls).toEqual([]);
  });

  test("links every document on the new work item", async () => {
    const { calls, link } = recorder();
    expect(await linkItem(WORK, DRAFT, CONVERSATION, link)).toBe(true);
    expect(calls).toEqual(["doc-1", "doc-2"]);
  });

  test("one failed link still tries the rest and reports the failure", async () => {
    const { calls, link } = recorder("doc-1");
    expect(await linkItem(WORK, DRAFT, CONVERSATION, link)).toBe(false);
    expect(calls).toHaveLength(2);
  });

  test("links need a work item", async () => {
    const { calls, link } = recorder();
    expect(await linkItem(undefined, DRAFT, CONVERSATION, link)).toBe(false);
    expect(calls).toEqual([]);
  });
});
