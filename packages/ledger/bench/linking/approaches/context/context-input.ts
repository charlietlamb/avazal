import type { LinkInput } from "../../../../src/links/link-input";
import type { AsOfView } from "../../arena/contract";

interface Membership {
  readonly subject: string;
  readonly work: string;
}

export interface ContextInput {
  readonly confirmed: readonly Membership[];
  readonly events: readonly LinkInput[];
  readonly membership: readonly Membership[];
}

export const contextInput = (view: AsOfView): ContextInput => {
  const visible = new Set(view.events.map(({ subject }) => subject));
  const membership = view
    .workItems()
    .filter(({ anchor }) => visible.has(anchor))
    .flatMap(({ anchor, subjects }) =>
      subjects
        .filter((subject) => visible.has(subject))
        .map((subject) => ({ subject, work: anchor }))
    );
  const workOf = new Map(
    membership.map(({ subject, work }) => [subject, work])
  );
  const prior = view
    .links()
    .filter(
      ({ at, from, rel, tier, to }) =>
        (tier === "confirmed" || tier === "verified") &&
        (rel === "discusses" || rel === "part_of") &&
        Date.parse(at) <= Date.parse(view.at) &&
        visible.has(from) &&
        visible.has(to)
    );
  const confirmed = [...Map.groupBy(prior, ({ from }) => from)].flatMap(
    ([subject, edges]) => {
      const works = new Set(edges.map(({ to }) => workOf.get(to) ?? to));
      const [work] = works;
      return work && works.size === 1 ? [{ subject, work }] : [];
    }
  );
  return { events: view.events, membership, confirmed };
};
