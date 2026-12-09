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

test("a Slack message renders shortcodes as emoji", () => {
  const html = renderToStaticMarkup(
    <EventMessage
      event={posted({
        text: ":hourglass_flowing_sand: *Preparing to swap*\nRelease #6899 · `0a94c5b2` :white_check_mark:",
      })}
    />
  );
  expect(html).toContain("⏳ ");
  expect(html).toContain("✅");
  expect(html).not.toContain(":hourglass_flowing_sand:");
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

const githubComment = (text: string, type = "github.comment.created") =>
  renderToStaticMarkup(<EventMessage event={posted({ text, type })} />);

test("a GitHub comment renders a Socket table without changing Markdown or code", () => {
  const table = [
    "<table>",
    "<thead><tr><th>Supply Chain<br/>Security</th></tr></thead>",
    "<tbody><tr><td>",
    '<a href="https://socket.dev/?tab=dependencies&amp;id=42"><img src="https://github-app-statics.socket.dev/score-61.svg" alt="61" width="9999" height="9999"></a>',
    "</td></tr></tbody>",
    "</table>",
  ].join("\n");
  const html = githubComment(
    "**Review** and `<table>`.\n\n" +
      table +
      "\n\n```html\n<table><tr><td>example</td></tr></table>\n```"
  );

  expect(html).toContain(">Review</strong>");
  expect(html).toContain("&lt;table&gt;</code>");
  expect(html).toContain("data-code-block");
  expect(html).toContain("&lt;td&gt;example&lt;/td&gt;");
  expect(html).toContain("Supply Chain<br/>Security</th>");
  expect(html).toContain(
    'href="https://socket.dev/?tab=dependencies&amp;id=42"'
  );
  expect(html).toContain('rel="noreferrer noopener"');
  expect(html).toContain(
    'src="https://github-app-statics.socket.dev/score-61.svg"'
  );
  expect(html).toContain('height="20"');
  expect(html).not.toContain("9999");
  expect(githubComment(table, "linear.comment.created")).toContain(
    "&lt;table&gt;"
  );
});

test("a GitHub comment table only renders supported elements, links and images", () => {
  const html = githubComment(
    [
      '<table id="untrusted" style="width:9999px"><tr><td>',
      '<a href="ftp://example.test/item" class="untrusted">Unsupported link</a>',
      '<img src="https://example.test/icon.svg" alt="Unsupported image">',
      '<img src="https://github-app-statics.socket.dev/diff-added.svg" srcset="https://example.test/icon.svg" alt="Added">',
      '<input value="Untrusted control"><iframe src="https://example.test/"></iframe>',
      "</td></tr></table>",
      "",
      "<div>Other HTML</div>",
    ].join("\n")
  );

  expect(html).toContain("</table>");
  expect(html).toContain("Unsupported link");
  expect(html).toContain("Unsupported image");
  expect(html).toContain("&lt;div&gt;Other HTML&lt;/div&gt;");
  expect(html).not.toContain("<a ");
  expect(html).not.toContain("example.test");
  expect(html).not.toContain("untrusted");
  expect(html).not.toContain("<input");
  expect(html).not.toContain("<iframe");
});
