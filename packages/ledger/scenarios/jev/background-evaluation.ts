import { Effect } from "effect";
import type { LinkerInput, LinkerResult } from "../linker/linker-contract";
import { backgroundFixture, type SearchBackground } from "./background-fixture";
import type { makeJevMeter } from "./meter";
import { observeJevMeter } from "./projection";

interface BackgroundEvaluation {
  readonly fixtureEvents: number;
  readonly hotOrgRawEvents: number;
  readonly link: (input: LinkerInput) => Effect.Effect<LinkerResult, unknown>;
  readonly meter: Effect.Effect.Success<ReturnType<typeof makeJevMeter>>;
  readonly orgId: string;
  readonly search: SearchBackground;
}

export const evaluateJevBackground = ({
  fixtureEvents,
  hotOrgRawEvents,
  orgId,
  search,
  link,
  meter,
}: BackgroundEvaluation) =>
  Effect.gen(function* () {
    const { primary, context, members } = yield* backgroundFixture(
      search,
      orgId
    );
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
      attempts: after.attempts.slice(before.attempts.length),
      fixtureEvents,
      hotOrgRawEvents,
      contextEvents: context.length,
      sourceSubjects: new Set(primary.map(({ subject }) => subject)).size,
      candidateGroups: result.groups ?? null,
      assumptions: [
        "Primary rows chosen by a fixed hash from the 4,096 latest hot-org fixture rows; remaining cohort rows provide context, not link sources.",
        "One retrospective pass; stored org sequence and member accounts observed in the cohort. No replays, no traffic from other organizations, no production identity churn.",
        "Eligibility is the pinned linker's default cascade; the estimate holds the cohort's raw-event rate and prompt sizes constant. It is not a statistical bound.",
      ],
    };
  }).pipe(Effect.withSpan("ScenarioJev.evaluateBackground"));
