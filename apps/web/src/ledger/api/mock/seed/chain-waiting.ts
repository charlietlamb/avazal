import type { ServerOutput } from "@/ledger/api/contract/server-operations";
import { at } from "@/ledger/api/mock/clock";
import { readFixture } from "@/ledger/api/mock/fixture";
import { actorOf, askId } from "@/ledger/api/mock/seed/ask-builders";
import { charlie, dan, maya } from "@/ledger/api/mock/seed/people";

type WaitingRow = ServerOutput<"work.get">["waiting"][number];

const ENG_412: readonly WaitingRow[] = [
  {
    ask: "ask_01acmewebhookretriescharli",
    kind: "reply",
    stage: "needsYou",
    shownAs: "reply",
    title: "Can we retry failed webhooks once?",
    asker: actorOf(maya),
    addressee: actorOf(charlie),
    lastAskedAt: at(0, "10:12"),
  },
  {
    ask: askId("01acmeinesdan"),
    kind: "reply",
    stage: "needsYou",
    shownAs: "reply",
    title: "Is the retry safe for Acme's refunds?",
    asker: actorOf(undefined),
    addressee: actorOf(dan),
    lastAskedAt: at(0, "09:40"),
  },
  {
    ask: askId("01acmerefundstwice"),
    kind: "reply",
    stage: "waiting",
    title: "Can Acme's refunds stop firing twice?",
    asker: actorOf(maya),
    addressee: actorOf(charlie),
    lastAskedAt: at(2, "10:50"),
  },
];

export const seedChainWaiting = (): ReadonlyMap<
  string,
  readonly WaitingRow[]
> => new Map(readFixture().waiting ? [["ENG-412", ENG_412]] : []);
