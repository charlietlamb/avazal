import { expect, test } from "bun:test";
import { componentsOf } from "../../src/work/components";
import type { Anchor } from "../../src/work/store/anchors";
import type { LinkEdge } from "../../src/work/store/bridges";

const anchor = (subject: string, firstSeq: number): Anchor => ({
  subject,
  firstSeq,
  firstAt: new Date(firstSeq),
  lastAt: new Date(firstSeq),
  role: "change",
});

const edge = (from: string, to: string, key: string): LinkEdge => ({
  from,
  to,
  key,
  rel: "implements",
  tier: "verified",
  seq: 1,
});

test("keeps component, edge and via ordering when graph edges are interleaved", () => {
  const nodes = ["side", "other", "head", "target", "aux", "orphan", "leaf"];
  const edges = [
    edge("side", "target", "e"),
    edge("other", "aux", "o"),
    edge("head", "side", "b"),
    edge("orphan", "leaf", "f"),
    edge("head", "target", "a"),
    edge("target", "join", "j"),
    edge("side", "join", "c"),
  ];
  const anchors = new Map([
    ["side", anchor("side", 1)],
    ["other", anchor("other", 2)],
    ["head", anchor("head", 1)],
  ]);
  const components = componentsOf("org", [...nodes, "join"], edges, anchors);
  expect(
    components.map(({ root, anchors: members, nodes, edges, via }) => ({
      root: root.subject,
      anchors: members.map(({ subject }) => subject),
      nodes,
      edges: edges.map(({ key }) => key),
      via: [...via],
    }))
  ).toEqual([
    {
      root: "head",
      anchors: ["head", "side"],
      nodes: ["side", "head", "target", "join"],
      edges: ["e", "b", "a", "j", "c"],
      via: [
        ["target", "a"],
        ["side", "b"],
        ["join", "j"],
      ],
    },
    {
      root: "other",
      anchors: ["other"],
      nodes: ["other", "aux"],
      edges: ["o"],
      via: [["aux", "o"]],
    },
  ]);
});

test("derives a deep connected graph without overflowing the stack", () => {
  const nodes = Array.from({ length: 80_000 }, (_, index) => String(index));
  const edges = nodes.slice(1).map((to, index) => edge(String(index), to, to));
  const [component] = componentsOf(
    "org",
    nodes,
    edges,
    new Map([["0", anchor("0", 1)]])
  );
  const last = String(nodes.length - 1);
  expect(component?.nodes).toEqual(nodes);
  expect(component?.via.size).toBe(edges.length);
  expect(component?.via.get(last)).toBe(last);
});
