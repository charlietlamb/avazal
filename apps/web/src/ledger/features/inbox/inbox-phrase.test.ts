import { expect, test } from "bun:test";
import { causePhrase } from "@/ledger/features/inbox/inbox-phrase";
import type { InboxItem, InboxView } from "@/ledger/queries/compose-inbox";

const told = (pr?: number) =>
  ({
    asker: { id: "per_maya", name: "Maya Patel" },
    item: {
      stage: "needsYou",
      shownAs: "tell",
      chain: { id: "wrk_eng409", key: "ENG-409", title: "Globex export" },
      cause: {
        _tag: "finished",
        news: "live",
        event: { data: { number: 99 } },
        ...(pr === undefined ? {} : { pr }),
      },
    } as unknown as InboxItem,
  }) as InboxView;

test("a Tell names the shipped pull request, then the chain", () => {
  expect(causePhrase(told(1187))).toBe("#1187 is live, tell Maya");
  expect(causePhrase(told())).toBe("ENG-409 is live, tell Maya");
});

test("a Decide names the pull request from its concise ask event", () => {
  const decide = {
    asker: { id: "github:user:dan-builds", name: "Dan" },
    item: {
      stage: "needsYou",
      kind: "decide",
      shownAs: "decide",
      chain: { id: "wrk_eng412", key: "ENG-412", title: "Acme retries" },
      cause: {
        _tag: "asked",
        event: { subject: "github:avazal/core/pull/1192" },
      },
    } as unknown as InboxItem,
  } as InboxView;
  expect(causePhrase(decide)).toBe("Dan asked you to review #1192");
});
