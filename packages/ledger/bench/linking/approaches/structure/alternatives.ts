import { Effect } from "effect";
import type { Judge } from "./cards";
import { exact, fullExact } from "./exact";
import type { Profile } from "./profile";
import {
  candidateText,
  pick,
  type RankedWork,
  rank,
  workCard,
} from "./ranking";

type Exact = RankedWork["ranked"][number];

export const jointChoice = <E, R>(
  judge: Judge<E, R>,
  sources: readonly Profile[],
  ranked: readonly RankedWork[],
  manifest: boolean
) =>
  Effect.gen(function* () {
    const shortlist = ranked
      .filter((item) => !manifest || item.ranked.some(({ ref }) => ref))
      .slice(0, 5);
    const pairs = shortlist.flatMap((item) => {
      const label = item.label;
      const workOnly = workCard(item, item.ranked.length);
      return [
        {
          item,
          exact: undefined,
          label,
          text: `Work item ${label}; exact unknown. Members:\n${workOnly.text}`,
        },
        ...item.ranked.map((candidate) => ({
          item,
          exact: candidate,
          label: `${label} + ${candidate.member.event.subject}`,
          text: `Work item ${label}; exact: ${candidateText(candidate.member)}`,
        })),
      ];
    });
    if (!pairs.length) {
      return [];
    }
    const label = yield* pick(
      judge,
      "joint",
      sources,
      pairs,
      [],
      pairs[0]?.label
    );
    const answer = pairs.find((pair) => pair.label === label);
    return answer ? [{ item: answer.item, choices: [answer.exact] }] : [];
  });

const plausible = ({ ref, files, shared, score }: Exact) =>
  ref || files.length > 0 || (shared >= 2 && score >= 0.26);

export const conflictExact = <E, R>(
  judge: Judge<E, R>,
  sources: readonly Profile[],
  item: RankedWork,
  manifest: boolean
) =>
  Effect.gen(function* () {
    const initial = yield* exact(judge, sources, item, manifest);
    if (manifest || sources.length < 2) {
      return initial;
    }
    const picks = sources.flatMap((source) => {
      const lead = rank(
        [source],
        item.ranked.map(({ member }) => member)
      )[0];
      return lead && plausible(lead) ? [lead.member.event.subject] : [];
    });
    const competingLeads = new Set(picks);
    if (competingLeads.size < 2) {
      return initial;
    }
    return yield* fullExact(judge, sources, item, false, competingLeads);
  });
