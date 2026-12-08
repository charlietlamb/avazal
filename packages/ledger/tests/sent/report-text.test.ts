import { expect, test } from "bun:test";
import { reportText } from "../../src/sent/report-text";

test("the report shows each person's sends, holds and mutes after a push", () => {
  expect(
    reportText(
      {
        sends: [
          {
            person_id: "(channel)",
            reason: "trigger",
            messages: 2,
            linked: 2,
            chars: 140,
          },
          {
            person_id: "per_charlie",
            reason: "agent.reply",
            messages: 3,
            linked: 2,
            chars: 410,
          },
          {
            person_id: "per_charlie",
            reason: "inbox.digest",
            messages: 1,
            linked: 1,
            chars: 620,
          },
          {
            person_id: "per_charlie",
            reason: "inbox.realtime",
            messages: 2,
            linked: 2,
            chars: 150,
          },
        ],
        holds: [
          { person_id: "per_charlie", reason: "awaiting_digest", items: 4 },
          { person_id: "per_charlie", reason: "muted", items: 1 },
          { person_id: "per_charlie", reason: "not_sent", items: 1 },
          { person_id: "per_dan", reason: "quiet", items: 2 },
        ],
        mutes: [{ person_id: "per_charlie", threads: 1 }],
      },
      "Bot sends for org_autumn since 2026-12-07T21:00:00.000Z"
    )
  ).toBe(
    [
      "Bot sends for org_autumn since 2026-12-07T21:00:00.000Z",
      "(channel)",
      "  sent   trigger 2",
      "         2 messages, 100% with source links, mean 140 chars",
      "  held   none",
      "  noise  0 threads muted after a push",
      "per_charlie",
      "  sent   agent.reply 3 · inbox.digest 1 · inbox.realtime 2",
      "         6 messages, 83% with source links, mean 358 chars",
      "  held   muted 1 · awaiting_digest 4 · not_sent 1",
      "  noise  1 thread muted after a push",
      "per_dan",
      "  sent   none",
      "         0 messages, – with source links, mean 0 chars",
      "  held   quiet 2",
      "  noise  0 threads muted after a push",
    ].join("\n")
  );
});

test("an empty window says nothing was sent", () => {
  expect(reportText({ sends: [], holds: [], mutes: [] }, "Header")).toBe(
    "Header\nNothing sent or held."
  );
});
