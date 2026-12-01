import { describe, expect, test } from "bun:test";
import { DocumentId, type FileNode } from "@avazal/schema/documents/documents";
import { CurrentMember, type Member } from "@avazal/schema/principal";
import { HttpServerResponse } from "@effect/platform";
import { Effect } from "effect";
import { foldersOf } from "../../src/public/handlers/documents";
import {
  InternalApi,
  type InternalClient,
} from "../../src/public/internal-api";
import { paginateCursor } from "../../src/public/page";

const node = (
  id: `doc_${string}`,
  parentId: `doc_${string}` | null,
  kind: FileNode["kind"] = "folder"
): FileNode => ({
  id: DocumentId.make(id),
  parentId: parentId === null ? null : DocumentId.make(parentId),
  name: id,
  kind,
  revisionId: null,
  version: 1,
  updatedAt: "2026-12-01T00:00:00.000Z",
});

describe("documents_context", () => {
  const root = node("doc_root", null);
  const team = node("doc_team", "doc_root");
  const plan = node("doc_plan", "doc_team", "file");
  const loose = node("doc_loose", null, "file");

  test("lists the folders a document sits in, outermost first", () => {
    expect(
      foldersOf([plan, loose, team, root], plan).map((folder) => folder.id)
    ).toEqual([root.id, team.id]);
  });

  test("a top-level document has no folders", () => {
    expect(foldersOf([plan, loose, team, root], loose)).toEqual([]);
  });
});

describe("linear_issues paging", () => {
  const UPSTREAM: Record<string, { items: string[]; next: string | null }> = {
    "": { items: ["a", "b", "c"], next: "page2" },
    page2: { items: ["d", "e"], next: null },
  };
  const asked: (string | undefined)[] = [];

  const client = {
    linear: {
      issues: (cursor: string | undefined) => {
        asked.push(cursor);
        const page = UPSTREAM[cursor ?? ""];
        return Effect.succeed({
          items: page?.items ?? [],
          nextCursor: page?.next ?? null,
        });
      },
    },
  };

  const page = (limit: number, cursor?: string) =>
    paginateCursor("linear.issues", { limit, cursor }, (api, upstream) =>
      (api as unknown as typeof client).linear.issues(upstream)
    ).pipe(
      Effect.provideService(InternalApi, client as unknown as InternalClient),
      Effect.provideService(CurrentMember, {} as Member),
      Effect.runSync
    );

  const walk = (limit: number) => {
    const seen: string[] = [];
    let cursor: string | undefined;
    for (;;) {
      const result = page(limit, cursor);
      if (HttpServerResponse.isServerResponse(result)) {
        throw new Error("unexpected response");
      }
      seen.push(...result.items);
      if (result.nextCursor === null) {
        return seen;
      }
      cursor = result.nextCursor;
    }
  };

  test("walks every issue once whatever the limit", () => {
    for (const limit of [1, 2, 3, 50]) {
      expect(walk(limit)).toEqual(["a", "b", "c", "d", "e"]);
    }
  });

  test("passes Linear's own cursor upstream and starts with none", () => {
    asked.length = 0;
    walk(50);
    expect(asked).toEqual([undefined, "page2"]);
  });
});
