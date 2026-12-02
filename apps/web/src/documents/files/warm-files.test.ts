import { describe, expect, test } from "bun:test";
import { DocumentId } from "@avazal/schema/documents/documents";
import { QueryClient } from "@tanstack/react-query";
import { warmFiles } from "@/documents/files/warm-files";

const prefetched = (document: DocumentId | undefined) => {
  const client = new QueryClient();
  const keys: unknown[] = [];
  client.prefetchQuery = (options) => {
    keys.push(options.queryKey);
    return Promise.resolve();
  };
  warmFiles(client, document);
  return keys;
};

describe("warmFiles", () => {
  test("warms only the file list when no document is open", () => {
    expect(prefetched(undefined)).toEqual([["documents", "list"]]);
  });

  test("warms the open document, never every file", () => {
    const id = DocumentId.make("doc_open");
    expect(prefetched(id)).toEqual([
      ["documents", "list"],
      ["documents", id],
    ]);
  });
});
