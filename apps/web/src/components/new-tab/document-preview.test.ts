import { describe, expect, test } from "bun:test";
import {
  documentExcerpt,
  openTask,
} from "@/components/new-tab/document-preview";

const MARKDOWN = `# Northwind pilot plan

Get **Northwind** live on [usage billing](https://x.test) in two regions.

- [x] Draft order form
- [ ] Agree retention wording for 7.2
`;

describe("documentExcerpt", () => {
  test("keeps body text without headings, tasks or markup", () => {
    expect(documentExcerpt(MARKDOWN)).toBe(
      "Get Northwind live on usage billing in two regions."
    );
  });
});

describe("openTask", () => {
  test("finds the first unchecked task", () => {
    expect(openTask(MARKDOWN)).toBe("Agree retention wording for 7.2");
  });

  test("is null when every task is done", () => {
    expect(openTask("- [x] Done")).toBeNull();
  });
});
