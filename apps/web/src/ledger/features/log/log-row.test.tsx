import { expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import type { EventView } from "@/ledger/api/contract/event";
import type { SourceSummary } from "@/ledger/api/contract/source";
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

const row = (event: EventView, eventSource: SourceSummary = source) =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <LogRow
        event={event}
        onOpen={() => undefined}
        selected={false}
        source={eventSource}
      />
    </QueryClientProvider>
  );

test("a Slack message reads as Slack shows it, not its markup", () => {
  const html = row({
    ...pushed("slack:user:T1:U1"),
    type: "slack.message.posted",
    data: { channelName: "team" },
    text: "<@U0AV9PNNMS7|Owen> can u check on this one ?",
  });
  expect(html).not.toContain("U0AV9PNNMS7");
  expect(html).toContain(">@Owen</span>");
  expect(html).toContain('title="@Owen can u check on this one ?"');
});

test("an inferred link reads as a suggestion with its confidence", () => {
  const html = row({
    ...pushed("slack:user:T1:U1"),
    type: "slack.message.posted",
    subject: "slack:C1:1.0",
    suggestions: [
      {
        from: "slack:C1:1.0",
        to: "github:useautumn/autumn/pull/6850",
        rel: "discusses",
        confidence: 0.75,
      },
    ],
  });
  expect(html).toContain(">autumn#6850<");
  expect(html).toContain('title="Suggested link · 75% confidence"');
});

test("a settled link names the pull request, not its path", () => {
  const html = row({
    ...pushed("github:user:charlietlamb"),
    refs: [{ rel: "fixes", to: "github:acme/shop/pull/12" }],
  });
  expect(html).toContain(">shop#12<");
  expect(html).not.toContain("Suggested");
});

test("an unlinked GitHub user shows their GitHub avatar and login", () => {
  const html = row(pushed("github:user:charlietlamb"));
  expect(html).toContain('src="https://github.com/charlietlamb.png?size=64"');
  expect(html).toContain(">charlietlamb<");
  expect(html).not.toContain(source.name);
});

test("an unlinked GitHub bot shows the avatar GitHub sent with the event", () => {
  const html = row({
    ...pushed("github:bot:cubic-dev-ai[bot]"),
    data: {
      actorImage: "https://avatars.githubusercontent.com/in/1082092?v=4",
    },
  });
  expect(html).toContain(
    'src="https://avatars.githubusercontent.com/in/1082092?v=4"'
  );
  expect(html).toContain(">cubic-dev-ai[bot]<");
});

test("an unlinked GitHub bot without a stored avatar shows its initial", () => {
  const html = row(pushed("github:bot:cubic-dev-ai[bot]"));
  expect(html).not.toContain("<img");
  expect(html).toContain(">c<");
  expect(html).toContain(">Source: GitHub<");
});

test("a linked person without a picture keeps their name and borrows the GitHub avatar", () => {
  const html = row({
    ...pushed("github:user:charlietlamb"),
    person: { id: "per_charlie", name: "Charlie Lamb" },
  });
  expect(html).toContain("github.com/charlietlamb.png");
  expect(html).toContain(">Charlie<");
});

test("a linked person's own picture wins over the GitHub avatar", () => {
  const html = row({
    ...pushed("github:user:charlietlamb"),
    person: { id: "per_charlie", name: "Charlie Lamb", image: "/me.png" },
  });
  expect(html).not.toContain("github.com/charlietlamb.png");
  expect(html).toContain('src="/me.png"');
});

test("an event with no GitHub actor falls back to the source", () => {
  const html = row(pushed(undefined));
  expect(html).not.toContain("<img");
  expect(html).toContain(source.name);
  expect(html.match(/<svg/g)).toHaveLength(1);
  expect(html).not.toContain("Source: GitHub");
});

test("an unlinked Linear user shows the name and avatar Linear sent", () => {
  const html = row({
    ...pushed("linear:user:u1"),
    type: "linear.issue.created",
    data: { actorName: "Ada Park", actorImage: "https://linear.app/ada.png" },
  });
  expect(html).toContain('src="https://linear.app/ada.png"');
  expect(html).toContain(">Ada<");
});

test("the source badge uses the event provider even with a GitHub actor avatar", () => {
  const html = row(
    {
      ...pushed("github:user:ada"),
      sourceId: "src_slack",
      type: "slack.message.posted",
      person: { id: "per_ada", name: "Ada Park" },
    },
    { id: "src_slack", kind: "slack", name: "Slack · Acme" }
  );
  expect(html).toContain('src="https://github.com/ada.png?size=64"');
  expect(html).toContain(">Source: Slack<");
  expect(html).not.toContain("Source: GitHub");
});
