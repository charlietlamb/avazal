import { expect, test } from "bun:test";
import type { Chain } from "@/ledger/api/contract/chain";
import { linkedOf } from "@/ledger/features/chains/chain-joins";

const PULL = "github:acme/app/pull/1418";
const TICKET = "linear:AVA-6";

const chain = {
  anchor: TICKET,
  confirmedLinks: [{ from: PULL, to: TICKET, rel: "touches" }],
  items: [
    {
      id: "evt_pull",
      type: "github.pull_request.opened",
      subject: PULL,
      title: "Opened #1418",
      refs: [],
    },
  ],
} as unknown as Chain;

const rows = (value: Chain) =>
  linkedOf(value).map(({ id, label, kind, confirmed }) => ({
    id,
    label,
    kind,
    unlinks: confirmed?.length ?? 0,
  }));

test("a link you confirmed is unlinkable from its row in Linked", () => {
  expect(rows(chain)).toEqual([
    { id: PULL, label: "app#1418", kind: "github", unlinks: 1 },
  ]);
});

test("a link joins the row of its far end, whichever way it points", () => {
  const flipped = {
    ...chain,
    confirmedLinks: [{ from: TICKET, to: PULL, rel: "touches" }],
  } as Chain;
  expect(rows(flipped)[0]?.unlinks).toBe(1);
});

test("a confirmed link whose events have not joined yet is listed straight away", () => {
  expect(rows({ ...chain, items: [] } as Chain)).toEqual([
    { id: PULL, label: "app#1418", kind: "github", unlinks: 1 },
  ]);
});

test("an unloaded event reads as a linked event, never its id", () => {
  const value = {
    ...chain,
    items: [],
    confirmedLinks: [{ from: "evt_thread", to: TICKET, rel: "discusses" }],
  } as Chain;
  expect(rows(value)).toEqual([
    { id: "evt_thread", label: "Linked event", kind: undefined, unlinks: 1 },
  ]);
});
