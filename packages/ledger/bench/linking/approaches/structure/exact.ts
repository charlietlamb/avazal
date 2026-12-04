import { Effect } from "effect";
import type { Judge } from "./cards";
import type { Profile } from "./profile";
import { candidateText, pick, type RankedWork, workCard } from "./ranking";

export const exact = <E, R>(
  judge: Judge<E, R>,
  sources: readonly Profile[],
  { ranked }: RankedWork,
  manifest: boolean
) =>
  Effect.gen(function* () {
    const eligible = ranked.filter((candidate) => {
      if (manifest) {
        return candidate.ref;
      }
      const competitors = ranked.filter((other) => other !== candidate);
      if (competitors.some(({ ref }) => ref)) {
        return false;
      }
      const uniquePath = candidate.files.some(
        (file) => !competitors.some(({ member }) => member.files.has(file))
      );
      const margin = candidate.score - (competitors[0]?.score ?? 0);
      return (
        candidate.ref ||
        uniquePath ||
        (candidate.shared >= 2 && candidate.score >= 0.46 && margin >= 0.18)
      );
    });
    if (!eligible.length) {
      return [];
    }
    if (manifest) {
      return yield* Effect.forEach(eligible, (candidate) =>
        Effect.map(
          pick(
            judge,
            "exact",
            sources,
            [
              {
                label: candidate.member.event.subject,
                text: candidateText(candidate.member),
              },
            ],
            [],
            candidate.member.event.subject
          ),
          (label) =>
            label === candidate.member.event.subject ? candidate : undefined
        )
      );
    }
    const label = yield* pick(
      judge,
      "exact",
      sources,
      eligible.map(({ member }) => ({
        label: member.event.subject,
        text: candidateText(member),
      })),
      [],
      eligible[0]?.member.event.subject
    );
    return [eligible.find(({ member }) => member.event.subject === label)];
  });

export const fullExact = <E, R>(
  judge: Judge<E, R>,
  sources: readonly Profile[],
  item: RankedWork,
  manifest: boolean,
  competingLeads?: ReadonlySet<string>,
  reconsider?: string
) =>
  Effect.gen(function* () {
    const context = workCard(item, item.ranked.length).text;
    const conflict = competingLeads
      ? `Conversation members favor different exact targets: ${[...competingLeads].join(", ")}. Judge the final activity in its own right; do not borrow an earlier exact target without evidence.`
      : undefined;
    const full = [reconsider, conflict, context].filter(Boolean).join("\n");
    const select = (candidates: RankedWork["ranked"]) =>
      Effect.map(
        pick(
          judge,
          "exact",
          sources,
          candidates.map(({ member }) => ({
            label: member.event.subject,
            text: candidateText(member),
          })),
          [],
          candidates[0]?.member.event.subject,
          full
        ),
        (label) =>
          candidates.find(({ member }) => member.event.subject === label)
      );
    return manifest
      ? yield* Effect.forEach(item.ranked, (candidate) => select([candidate]))
      : [yield* select(item.ranked)];
  });
