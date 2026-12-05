import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { EventView } from "@/ledger/api/contract/event";
import { LogRow } from "@/ledger/features/log/log-row";

const source = {
  id: "src_github",
  kind: "github",
  name: "GitHub · acme",
} as const;

const pushed = (actor: string | undefined): EventView => ({
  actor,
  id: "evt_push",
  occurredAt: "2026-12-05T10:00:00.000Z",
  organizationId: "org_acme",
  receivedAt: "2026-12-05T10:00:00.000Z",
  refs: [],
  seq: 1,
  sourceId: source.id,
  subject: "github:acme/shop/commit/abc",
  timeSource: "provided",
  title: "Fix the build",
  type: "github.push",
});

const row = (event: EventView) =>
  renderToStaticMarkup(
    <LogRow
      event={event}
      onOpen={() => undefined}
      selected={false}
      source={source}
    />
  );

test("an unlinked GitHub user shows their GitHub avatar and login", () => {
  const html = row(pushed("github:user:charlietlamb"));
  expect(html).toContain('src="https://github.com/charlietlamb.png?size=64"');
  expect(html).toContain(">charlietlamb<");
  expect(html).not.toContain(source.name);
});

test("an unlinked GitHub bot shows its GitHub avatar and login", () => {
  const html = row(pushed("github:bot:cubic-dev-ai[bot]"));
  expect(html).toContain(
    'src="https://github.com/cubic-dev-ai%5Bbot%5D.png?size=64"'
  );
  expect(html).toContain(">cubic-dev-ai[bot]<");
});

test("a linked person wins over the GitHub account", () => {
  const html = row({
    ...pushed("github:user:charlietlamb"),
    person: { id: "per_charlie", name: "Charlie Lamb" },
  });
  expect(html).not.toContain("github.com/charlietlamb.png");
  expect(html).toContain(">Charlie<");
});

test("an event with no GitHub actor falls back to the source", () => {
  const html = row(pushed(undefined));
  expect(html).not.toContain("<img");
  expect(html).toContain(source.name);
});
