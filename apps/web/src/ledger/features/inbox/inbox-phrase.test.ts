import { expect, test } from "bun:test";
import {
  causePhrase,
  clearedPhrase,
  placeLabel,
} from "@/ledger/features/inbox/inbox-phrase";
import type { InboxItem, InboxView } from "@/ledger/queries/compose-inbox";

const told = (
  pr?: number,
  stage: InboxItem["stage"] = "needsYou",
  news: "live" | "wontShip" = "live"
) =>
  ({
    asker: { id: "per_maya", name: "Maya Patel" },
    item: {
      stage,
      shownAs: "tell",
      chain: { id: "wrk_eng409", key: "ENG-409", title: "Globex export" },
      cause: {
        _tag: "finished",
        news,
        event: { data: { number: 99 } },
        ...(pr === undefined ? {} : { pr }),
      },
    } as unknown as InboxItem,
  }) as InboxView;

test("a Tell names the shipped pull request, then the chain", () => {
  expect(causePhrase(told(1187))).toBe("#1187 is live, tell Maya");
  expect(causePhrase(told())).toBe("ENG-409 is live, tell Maya");
});

test("a canceled request in Done is not described as shipped", () => {
  expect(causePhrase(told(undefined, "done", "wontShip"))).toBe(
    "ENG-409 won't ship"
  );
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

test("a cleared reply names the PR or Linear issue that finished it, not the chain", () => {
  const view = told(undefined, "done");
  const merged = {
    ...view,
    item: {
      ...view.item,
      cause: {
        _tag: "finished",
        news: "live",
        event: {
          type: "github.pull_request.merged",
          subject: "github:avazal/core/pull/1187",
        },
      },
    },
  } as unknown as InboxView;
  const linear = (news: "live" | "wontShip") =>
    ({
      ...view,
      item: {
        ...view.item,
        cause: {
          _tag: "finished",
          news,
          event: {
            type: "linear.issue.moved",
            subject: "linear:ENG-411",
          },
        },
      },
    }) as unknown as InboxView;
  expect(clearedPhrase(merged)).toBe("#1187 merged");
  expect(clearedPhrase(linear("live"))).toBe("ENG-411 done");
  expect(clearedPhrase(linear("wontShip"))).toBe("ENG-411 won't ship");
});

test.each([
  [{ source: "generic", name: "linear:ENG-412" }, "ENG-412"],
  [{ source: "github", name: "github:avazal/core/pull/1192" }, "core#1192"],
  [{ source: "github", name: "avazal/core" }, "core"],
  [{ source: "slack", name: "slack:C0123:1740000000.1234" }, "Slack thread"],
  [{ source: "slack", name: "#support" }, "# support"],
] satisfies [
  InboxItem["place"],
  string,
][])("formats an Inbox place %j as %s", (place, label) => {
  expect(placeLabel({ place })).toBe(label);
});
