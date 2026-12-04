import { Effect } from "effect";
import type { LinkInput } from "../../../../src/links/link-input";
import { abstention, linkDecision } from "./approach";
import type { Judge } from "./cards";
import { chooseWork, prepare, workTarget } from "./work";

export const hybrid = <E, R>(
  focal: LinkInput,
  events: readonly LinkInput[],
  workJudge: Judge<E, R>,
  exactJudge: Judge<E, R>
) =>
  Effect.gen(function* () {
    const online = prepare("online", focal, events);
    const flat = prepare("flat", focal, events);
    const work = yield* chooseWork(
      online.ranked,
      online.sources,
      workJudge,
      [],
      online.manifest,
      "work"
    );
    const flatPicks = yield* chooseWork(
      flat.ranked,
      flat.sources,
      exactJudge,
      [],
      flat.manifest,
      "exact"
    );
    const members = new Set(
      work.flatMap(({ cluster }) =>
        cluster.members.map(({ event }) => event.subject)
      )
    );
    const exact = flatPicks.filter(({ label }) => members.has(label));
    const decisions = [
      ...work.map((item) =>
        linkDecision(
          "work",
          workTarget(item, focal),
          focal,
          online.manifest,
          item.ranked[0]?.evidence ?? []
        )
      ),
      ...exact.map((item) =>
        linkDecision(
          "exact",
          item.label,
          focal,
          flat.manifest,
          item.ranked[0]?.evidence ?? []
        )
      ),
    ];
    if (!exact.length) {
      decisions.push(abstention(focal, flat.manifest));
    }
    return decisions;
  });
