import { expect, test } from "bun:test";
import { isFinished } from "../../src/work/close-rule";
import type { Component } from "../../src/work/components";
import type { Anchor } from "../../src/work/store/anchors";
import type { LinkEdge } from "../../src/work/store/bridges";

const at = new Date(0);
const anchor = (subject: string, role: string): Anchor => ({
  subject,
  role,
  firstAt: at,
  lastAt: at,
  firstSeq: 1,
});
const edge = (from: string, to: string, seq: number): LinkEdge => ({
  from,
  to,
  seq,
  key: `edge-${seq}`,
  rel: "implements",
  tier: "verified",
});
const ticket = anchor("ticket", "ticket");
const otherTicket = anchor("other-ticket", "ticket");
const change = anchor("change", "change");
const component: Component = {
  id: "work",
  anchors: [ticket, otherTicket, change],
  root: ticket,
  nodes: [ticket.subject, otherTicket.subject, change.subject, "bridge"],
  edges: [
    edge(change.subject, ticket.subject, 12),
    edge(otherTicket.subject, "bridge", 9),
    edge(change.subject, "bridge", 2),
  ],
  via: new Map(),
};
const states = (doneAt: number, openedAt: number) =>
  new Map([
    [ticket.subject, { state: "closed", seq: 3 }],
    [otherTicket.subject, { state: "done", seq: doneAt }],
    [change.subject, { state: "open", seq: openedAt }],
  ]);

test("the first path to either ticket sets when an open change joined", () => {
  expect(isFinished(component, states(8, 1))).toBe(false);
  expect(isFinished(component, states(9, 1))).toBe(true);
  expect(isFinished(component, states(9, 10))).toBe(false);
});

test("without joins only the change's own state sequence can reopen work", () => {
  const unlinked = { ...component, edges: [] };
  expect(isFinished(unlinked, states(3, 3))).toBe(true);
  expect(isFinished(unlinked, states(3, 4))).toBe(false);
});
