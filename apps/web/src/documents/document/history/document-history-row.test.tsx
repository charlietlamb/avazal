import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { DocumentHistoryRow } from "./document-history-row";

test("deleted authors are labeled without exposing a fabricated identity", () => {
  const html = renderToStaticMarkup(
    <DocumentHistoryRow
      onOpen={() => undefined}
      revision={{
        actorId: null,
        origin: "native",
        createdAt: "2026-01-01T00:00:00Z",
      }}
    />
  );
  expect(html).toContain("Deleted user");
});
test("known authors retain the existing version label", () => {
  const html = renderToStaticMarkup(
    <DocumentHistoryRow
      onOpen={() => undefined}
      revision={{
        actorId: "user_known",
        origin: "remote",
        createdAt: "2026-01-01T00:00:00Z",
      }}
    />
  );
  expect(html).toContain("Source update");
  expect(html).not.toContain("Deleted user");
});
