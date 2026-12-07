import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { EventView } from "@/ledger/api/contract/event";
import { EventMessage } from "@/ledger/features/event/event-message";

const posted = (extra: Partial<EventView>): EventView => ({
  id: "evt_posted",
  occurredAt: "2026-12-07T13:27:00.000Z",
  organizationId: "org_acme",
  receivedAt: "2026-12-07T13:27:00.000Z",
  refs: [],
  seq: 1,
  sourceId: "src_slack",
  subject: "slack:C1:1.0",
  timeSource: "provided",
  title: "Message in #team",
  type: "slack.message.posted",
  ...extra,
});

test("a Slack message shows its decoded body", () => {
  const html = renderToStaticMarkup(
    <EventMessage
      event={posted({
        text: "<@U0AV9PNNMS7|Owen> can u check on this one ?\nR&amp;D",
      })}
    />
  );
  expect(html).toContain(">@Owen</span>");
  expect(html).toContain("can u check on this one ?\nR&amp;D");
  expect(html).not.toContain("U0AV9PNNMS7");
});

test("a shared message shows who wrote it and what it said", () => {
  const html = renderToStaticMarkup(
    <EventMessage
      event={posted({
        text: "<@U1|Owen> can u check on this one ?",
        shared: [
          {
            author: "sarath",
            link: "https://acme.slack.com/archives/C1/p1",
            text: "<@U2|Ayush> Thanks. Medium has run clean",
          },
        ],
      })}
    />
  );
  expect(html).toContain(">sarath<");
  expect(html).toContain(">@Ayush</span>");
  expect(html).toContain('href="https://acme.slack.com/archives/C1/p1"');
});

test("a Slack message renders links, code, styles, quotes and lists like Slack", () => {
  const html = renderToStaticMarkup(
    <EventMessage
      event={posted({
        text: "*fix* in <https://github.com/acme/app/pull/1190|#1190>, checks `plan_changed_at` in <#C07TEAM|team> <!here>\n```const reset = once(job);```\n&gt; quoted\n• first\n• second",
      })}
    />
  );
  expect(html).toContain('class="font-bold text-ink">fix</span>');
  expect(html).toContain('href="https://github.com/acme/app/pull/1190"');
  expect(html).toContain(">#1190</a>");
  expect(html).toContain('class="code-inline">plan_changed_at</span>');
  expect(html).toContain(">#team</span>");
  expect(html).toContain(">@here</span>");
  expect(html).toContain("data-code-block");
  expect(html).toContain("const reset = once(job);");
  expect(html).toContain("<span>quoted</span></blockquote>");
  expect(html).toContain("<span>• first\n• second</span>");
  expect(html).not.toContain("```");
  expect(html).not.toContain("C07TEAM");
});

test("the message sits alone in its card, without reply counts", () => {
  const html = renderToStaticMarkup(
    <EventMessage
      event={posted({
        text: "ship it?",
        data: { replyCount: 3, parent: "slack:C1:0.9" },
      })}
    />
  );
  expect(html).toContain('aria-label="Message"');
  expect(html).toContain("bg-fill-card");
  expect(html).not.toContain("replies");
  expect(html).not.toContain("Reply to");
});

test("an event without text or shares shows nothing", () => {
  expect(renderToStaticMarkup(<EventMessage event={posted({})} />)).toBe("");
});

test("a Linear comment renders its markdown", () => {
  const html = renderToStaticMarkup(
    <EventMessage
      event={posted({
        type: "linear.comment.created",
        text: "Two copies:\n\n- **17 Aug, #autumn-tana:** [Updated DPA](https://acme.slack.com/archives/C1/p1)\n- **25 Feb:** the older one",
      })}
    />
  );
  expect(html).toContain("<strong");
  expect(html).toContain(">17 Aug, #autumn-tana:</strong>");
  expect(html).toContain('href="https://acme.slack.com/archives/C1/p1"');
  expect(html).toContain('target="_blank"');
  expect(html).toContain(">Updated DPA</a>");
  expect(html).toContain("<ul");
  expect(html).not.toContain("**");
});
