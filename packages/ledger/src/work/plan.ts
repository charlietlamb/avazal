import type { Anchor } from "./store/anchors";
import { isFinished } from "./close-rule";
import type { Component } from "./components";
import { workIdOf } from "./ids";
import type { ItemRow, Lifecycle, MemberRow, Plan } from "./types";

export interface PlanInput {
  readonly components: readonly Component[];
  readonly floor: number;
  readonly old: ReadonlyMap<string, ItemRow>;
  readonly oldWork: ReadonlyMap<string, string>;
  readonly orgId: string;
  readonly states: ReadonlyMap<string, string>;
}

const latest = (anchors: readonly Anchor[]) =>
  new Date(Math.max(...anchors.map(({ lastAt }) => lastAt.getTime())));

const unchanged = (prior: ItemRow | undefined, next: ItemRow) =>
  prior !== undefined &&
  prior.state === next.state &&
  prior.anchor === next.anchor &&
  prior.mergedInto === next.mergedInto &&
  prior.lastAt.getTime() === next.lastAt.getTime();

const surviving = (
  input: PlanInput,
  comp: Component
): { item: ItemRow; events: Lifecycle[] } => {
  const prior = input.old.get(comp.id);
  const was =
    prior === undefined || prior.state === "merged" ? "open" : prior.state;
  const next = isFinished(comp, input.states) ? "closed" : "open";
  const at = { workId: comp.id, members: comp.nodes };
  const events: Lifecycle[] = [
    ...(prior === undefined
      ? [
          {
            ...at,
            type: "opened" as const,
            data: { anchor: comp.root.subject },
          },
        ]
      : []),
    ...(was === "open" && next === "closed"
      ? [
          {
            ...at,
            type: "closed" as const,
            data: {
              asOfSeq: input.floor,
              anchors: comp.anchors.map(({ subject }) => subject),
            },
          },
        ]
      : []),
    ...(was === "closed" && next === "open"
      ? [{ ...at, type: "reopened" as const, data: { asOfSeq: input.floor } }]
      : []),
  ];
  return {
    events,
    item: {
      id: comp.id,
      state: next,
      anchor: comp.root.subject,
      openedAt: prior?.openedAt ?? comp.root.firstAt,
      lastAt: latest(comp.anchors),
    },
  };
};

const absorbed = (input: PlanInput, comp: Component) =>
  comp.anchors.slice(1).flatMap((anchor) => {
    const id = workIdOf(input.orgId, anchor.subject);
    const prior = input.old.get(id);
    if (prior?.state === "merged" && prior.mergedInto === comp.id) {
      return [];
    }
    const item: ItemRow = {
      id,
      state: "merged",
      anchor: anchor.subject,
      mergedInto: comp.id,
      openedAt: prior?.openedAt ?? anchor.firstAt,
      lastAt: anchor.lastAt,
    };
    const events: Lifecycle[] = [
      ...(prior === undefined
        ? [
            {
              workId: id,
              type: "opened" as const,
              data: { anchor: anchor.subject },
            },
          ]
        : []),
      { workId: comp.id, type: "merged", data: { from: id } },
    ];
    return [{ item, events }];
  });

const splits = (input: PlanInput): Lifecycle[] => {
  const parts = new Map<string, Set<string>>();
  for (const comp of input.components) {
    for (const { subject } of comp.anchors) {
      const from = input.oldWork.get(subject);
      if (from !== undefined) {
        parts.set(from, (parts.get(from) ?? new Set()).add(comp.id));
      }
    }
  }
  return [...parts]
    .filter(([, ids]) => ids.size > 1)
    .map(([workId, ids]) => ({
      workId,
      type: "split",
      data: { parts: [...ids].toSorted() },
    }));
};

const memberRows = (comp: Component): MemberRow[] =>
  comp.nodes.map((subject) => ({
    subject,
    workId: comp.id,
    kind: "part_of",
    via: comp.via.get(subject),
  }));

export const planWork = (input: PlanInput): Plan => {
  const parts = input.components.flatMap((comp) => [
    surviving(input, comp),
    ...absorbed(input, comp),
  ]);
  return {
    items: parts
      .map(({ item }) => item)
      .filter((item) => !unchanged(input.old.get(item.id), item)),
    events: [...splits(input), ...parts.flatMap(({ events }) => events)],
    members: input.components.flatMap(memberRows),
  };
};
