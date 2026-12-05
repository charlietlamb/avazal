import { Effect } from "effect";
import type { LinkInput } from "../../../../src/links/link-input";
import { runsOf } from "../../../../src/links/linker-runs";
import { candidateGroups } from "../../../../src/links/linker-steps";
import { orgGraph } from "../../../../src/links/org-graph";
import {
  EmbedError,
  embedTexts,
  semanticTexts,
} from "../../../../src/links/semantic";
import { threadRootOf } from "../../../../src/links/structural";
import type { HardPerson } from "../../../fixtures/linking/hard-set";
import { addRegressionNeighbours } from "../../regression-neighbours";

export interface JudgeView {
  readonly events: readonly LinkInput[];
  readonly members: readonly HardPerson[];
}

export const shortlist = (focal: LinkInput, view: JudgeView) =>
  Effect.gen(function* () {
    const at = Date.parse(focal.occurredAt);
    const history = view.events
      .filter(
        (event) =>
          event.organizationId === focal.organizationId &&
          Date.parse(event.occurredAt) < at
      )
      .sort((a, b) => a.seq - b.seq);
    const visible = new Set(history.map(({ subject }) => subject));
    const runs = runsOf([focal], { context: history, members: view.members });
    const run = runs.get(focal.organizationId);
    if (!run) {
      return [];
    }
    const graph = orgGraph(run, new Map());
    const vectors = yield* embedTexts(semanticTexts(run.state.index));
    if (vectors?.missing.size) {
      return yield* new EmbedError({
        reason: "Judge shortlist embeddings incomplete",
      });
    }
    const groups = candidateGroups(graph, undefined, vectors, false);
    return addRegressionNeighbours(graph, groups, 24 * 3_600_000, vectors)
      .filter(
        ({ source }) =>
          source.subject === focal.subject ||
          source.subject === threadRootOf(focal)
      )
      .flatMap((group) => {
        const candidates = group.candidates.filter(
          ({ target }) =>
            visible.has(target.subject) && target.subject !== focal.subject
        );
        return candidates.length
          ? [
              {
                ...group,
                candidates,
                source: {
                  ...group.source,
                  last: at,
                  people: new Set(focal.actor ? [focal.actor] : []),
                  text: [focal.title, focal.text].filter(Boolean).join("\n"),
                },
              },
            ]
          : [];
      });
  }).pipe(Effect.withSpan("JudgeSpike.shortlist"));
