import type { LinkInput } from "../../src/links/link-input";
import type {
  HardActorTruth,
  HardLink,
  HardWorkItem,
} from "../fixtures/linking/hard-set";

export type Split = HardWorkItem["split"];

export interface Truth {
  readonly actors: ReadonlyMap<string, HardActorTruth>;
  readonly items: ReadonlyMap<string, HardWorkItem>;
  readonly itemsOf: (subject: string) => ReadonlySet<string>;
  readonly links: readonly (HardLink & { readonly fromSubject: string })[];
  readonly sameItem: (a: string, b: string) => boolean;
  readonly splitOf: (subject: string) => Split | undefined;
}

const none: ReadonlySet<string> = new Set();

export const truthOf = (
  set: {
    readonly actors: readonly HardActorTruth[];
    readonly links: readonly HardLink[];
    readonly workItems: readonly HardWorkItem[];
  },
  byKey: ReadonlyMap<string, LinkInput>
): Truth => {
  const membership = new Map<string, Set<string>>();
  for (const item of set.workItems) {
    for (const subject of item.subjects) {
      const owners = membership.get(subject) ?? new Set<string>();
      owners.add(item.id);
      membership.set(subject, owners);
    }
  }
  const items = new Map(set.workItems.map((item) => [item.id, item]));
  const itemsOf = (subject: string) => membership.get(subject) ?? none;
  return {
    items,
    itemsOf,
    actors: new Map(set.actors.map((actor) => [actor.actor, actor])),
    links: set.links.map((link) => ({
      ...link,
      fromSubject: byKey.get(link.from)?.subject ?? link.from,
    })),
    sameItem: (a, b) => {
      const right = itemsOf(b);
      return [...itemsOf(a)].some((item) => right.has(item));
    },
    splitOf: (subject) => {
      const [first] = itemsOf(subject);
      return first === undefined ? undefined : items.get(first)?.split;
    },
  };
};
