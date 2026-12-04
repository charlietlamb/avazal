import { Effect } from "effect";
import type { LinkerInput, LinkerResult } from "../linker/linker-contract";
import { backgroundFixture } from "./background-fixture";
import type { makeJevMeter } from "./meter";
import { observeJevMeter } from "./projection";

interface BackgroundEvaluation {
  readonly fixtureEvents: number;
  readonly link: (input: LinkerInput) => Effect.Effect<LinkerResult, unknown>;
  readonly meter: Effect.Effect.Success<ReturnType<typeof makeJevMeter>>;
}

export const evaluateJevBackground = ({
  fixtureEvents,
  link,
  meter,
}: BackgroundEvaluation) =>
  Effect.gen(function* () {
    const fixture = backgroundFixture(fixtureEvents);
    const { primary, context, members, orgId, rawEvents } = fixture;
    const before = yield* meter.snapshot;
    const result = yield* link({
      mode: "jev",
      orgId,
      events: primary,
      context,
      members,
    });
    const after = yield* meter.snapshot;
    const measured = observeJevMeter(before, after);

    return {
      sample: {
        ...measured,
        rawEvents: primary.length,
        failedCalls: (result.calls ?? []).filter(({ failure }) => failure)
          .length,
      },
      fixtureEvents,
      hotOrgRawEvents: rawEvents,
      contextEvents: context.length,
      sourceSubjects: new Set(primary.map(({ subject }) => subject)).size,
      candidateGroups: result.groups ?? null,
      assumptions: [
        "Primary rows chosen by a fixed hash from the 4,096 latest hot-org fixture rows; remaining cohort rows provide context, not link sources.",
        "One retrospective pass; synthetic chronological sequence and seeded member accounts. No replays, no traffic from other organizations, no production identity churn.",
        "Eligibility is the pinned linker's default cascade; the estimate holds the cohort's raw-event rate and prompt sizes constant. It is not a statistical bound.",
      ],
    };
  }).pipe(Effect.withSpan("ScenarioJev.evaluateBackground"));
