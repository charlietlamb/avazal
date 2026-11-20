import { describe, expect, test } from "bun:test";
import { ConversationId } from "@avazal/schema/chat/ids";
import type { DocumentId } from "@avazal/schema/documents/documents";
import type { WorkItem } from "@avazal/schema/tasks/work";
import { EMPTY_DRAFT } from "@/tasks/new-item/item-draft";
import { linkItem } from "@/tasks/new-item/link-item";

const CONVERSATION = ConversationId.make("chcv_team");
const WORK = { id: "work-1" } as unknown as WorkItem;
const DOC = "doc-1" as DocumentId;
const DRAFT = {
  ...EMPTY_DRAFT,
  development: {
    kind: "pull" as const,
    url: "https://github.com/acme/app/pull/1",
    label: "PR #1",
  },
  documents: [DOC],
};

const recorder = (fail: "development" | "document" | null = null) => {
  const calls: string[] = [];
  const run = (kind: "development" | "document", detail: string) => {
    calls.push(`${kind} ${detail}`);
    return kind === fail
      ? Promise.reject(new Error("GitHub said no"))
      : Promise.resolve();
  };
  return {
    calls,
    links: {
      development: (_id: unknown, _conversation: unknown, url: string) =>
        run("development", url),
      document: (_id: unknown, _conversation: unknown, id: DocumentId) =>
        run("document", id),
    } as unknown as Parameters<typeof linkItem>[3],
  };
};

describe("linking a created item", () => {
  test("a plain item links nothing", async () => {
    const { calls, links } = recorder();
    expect(await linkItem(undefined, EMPTY_DRAFT, CONVERSATION, links)).toBe(
      true
    );
    expect(calls).toEqual([]);
  });

  test("links the branch or PR and every document on the new work item", async () => {
    const { calls, links } = recorder();
    expect(await linkItem(WORK, DRAFT, CONVERSATION, links)).toBe(true);
    expect(calls).toEqual([
      "development https://github.com/acme/app/pull/1",
      "document doc-1",
    ]);
  });

  test("one failed link still tries the rest and reports the failure", async () => {
    const { calls, links } = recorder("development");
    expect(await linkItem(WORK, DRAFT, CONVERSATION, links)).toBe(false);
    expect(calls).toHaveLength(2);
  });

  test("links need a work item", async () => {
    const { calls, links } = recorder();
    expect(await linkItem(undefined, DRAFT, CONVERSATION, links)).toBe(false);
    expect(calls).toEqual([]);
  });
});
