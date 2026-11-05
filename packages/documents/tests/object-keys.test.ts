import { describe, expect, test } from "bun:test";
import {
  planObjectKey,
  revisionObjectKey,
} from "../src/repositories/content-store";

describe("document object keys", () => {
  test("revision bodies keep their stored key", () => {
    expect(
      revisionObjectKey({
        organizationId: "org_1",
        documentId: "doc_1",
        id: "drev_1",
      })
    ).toBe("org/org_1/documents/doc_1/revisions/drev_1/body.enc");
  });

  test("publish plans keep their stored key", () => {
    expect(
      planObjectKey({
        organizationId: "org_1",
        documentId: "doc_1",
        id: "dop_1",
      })
    ).toBe("org/org_1/documents/doc_1/operations/dop_1/plan.enc");
  });
});
