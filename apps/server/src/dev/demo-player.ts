import type {
  DemoEvent,
  DemoEventOf,
  DemoFireRequest,
  DemoPresetInfo,
  DemoScenarioInfo,
  DemoState,
} from "@avazal/schema/dev/demo";
import { surfaceOf } from "@avazal/schema/dev/demo";
import {
  Clock,
  Config,
  Duration,
  Effect,
  FiberHandle,
  Match,
  Option,
  Ref,
} from "effect";
import { makeDemoAgents } from "./demo-agents";
import { makeDemoCalendar } from "./demo-calendar";
import { makeDemoChat } from "./demo-chat";
import { DemoUnavailable } from "./demo-errors";
import { makeDemoGithub } from "./demo-github";
import { makeDemoMail } from "./demo-mail";
import {
  DEMO_DEFAULT_EMAILS,
  DEMO_PRESETS,
  DEMO_SCENARIOS,
  demoName,
} from "./demo-presets";

const LOG_LIMIT = 30;
const DEFAULT_INTERVAL_MS = 3000;

interface Position {
  readonly defaults: number;
  readonly log: DemoState["log"];
  readonly logId: number;
  readonly position: number;
  readonly scenario: string | null;
}

const describe = (event: DemoEvent) =>
  Match.value(event).pipe(
    Match.tag(
      "Email",
      ({ from, subject }) => `Email from ${from.name}: ${subject}`
    ),
    Match.tag(
      "Message",
      ({ author, channel, text }) =>
        `${demoName(author)} in ${demoName(channel)}: ${text}`
    ),
    Match.tag(
      "Reply",
      ({ author, channel, text }) =>
        `${demoName(author)} replied in ${demoName(channel)}: ${text}`
    ),
    Match.tag(
      "Reaction",
      ({ author, channel, emoji }) =>
        `${demoName(author)} reacted ${demoName(emoji)} in ${demoName(channel)}`
    ),
    Match.tag(
      "Typing",
      ({ author, channel }) =>
        `${demoName(author)} typing in ${demoName(channel)}`
    ),
    Match.tag(
      "Edit",
      ({ channel, text }) => `Edit in ${demoName(channel)}: ${text}`
    ),
    Match.tag("Merge", ({ pull, title }) => `#${pull} merged: ${title}`),
    Match.tag("Invite", ({ from, title }) => `${from.name} invites: ${title}`),
    Match.tag("AgentRun", ({ title }) => `Agent run: ${title}`),
    Match.exhaustive
  );

export const DEMO_PRESET_LIST: readonly DemoPresetInfo[] = Object.entries(
  DEMO_PRESETS
).map(([name, preset]) => ({
  name,
  label: preset.label,
  surface: surfaceOf(preset.event),
  kind: preset.event._tag,
}));

export const DEMO_SCENARIO_LIST: readonly DemoScenarioInfo[] = Object.entries(
  DEMO_SCENARIOS
).map(([name, scenario]) => ({
  name,
  label: scenario.label,
  steps: scenario.steps.length,
}));

const draftMatch = (text: string) =>
  text
    .split("\n\n")
    .reduce((longest, paragraph) =>
      paragraph.length > longest.length ? paragraph : longest
    );

export const makeDemoPlayer = Effect.gen(function* () {
  const mail = yield* makeDemoMail;
  const chat = yield* makeDemoChat;
  const github = yield* makeDemoGithub;
  const calendar = yield* makeDemoCalendar;
  const agents = yield* makeDemoAgents;
  const draftsUrl = yield* Config.option(Config.string("ANTHROPIC_API_URL"));
  const current = yield* Ref.make<Position>({
    defaults: 0,
    log: [],
    logId: 0,
    position: 0,
    scenario: null,
  });
  const player = yield* FiberHandle.make();
  const stepLock = yield* Effect.makeSemaphore(1);

  const scriptDraft = (email: DemoEventOf<"Email">) =>
    Option.match(Option.all([draftsUrl, Option.fromNullable(email.draft)]), {
      onNone: () => Effect.void,
      onSome: ([url, body]) =>
        Effect.tryPromise(() =>
          fetch(`${url}/demo/draft`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ match: draftMatch(email.text), body }),
          })
        ).pipe(
          Effect.catchAll(() => Effect.logWarning("demo draft not scripted"))
        ),
    });

  const dispatch = (event: DemoEvent) =>
    Match.value(event).pipe(
      Match.tag("Email", (email) =>
        Effect.zipRight(scriptDraft(email), mail.deliver(email))
      ),
      Match.tag("Message", chat.message),
      Match.tag("Reply", chat.reply),
      Match.tag("Reaction", chat.react),
      Match.tag("Typing", chat.typing),
      Match.tag("Edit", chat.edit),
      Match.tag("Merge", github.merge),
      Match.tag("Invite", (invite) =>
        Effect.flatMap(calendar.invite(invite), mail.deliver)
      ),
      Match.tag("AgentRun", agents.start),
      Match.exhaustive
    );

  const record = (label: string, error: string | null) =>
    Effect.flatMap(Clock.currentTimeMillis, (at) =>
      Ref.update(current, (state) => ({
        ...state,
        logId: state.logId + 1,
        log: [{ id: state.logId + 1, at, label, error }, ...state.log].slice(
          0,
          LOG_LIMIT
        ),
      }))
    );

  const fireEvent = (event: DemoEvent, label = describe(event)) =>
    dispatch(event).pipe(
      Effect.zipRight(record(label, null)),
      Effect.tapError((error) => record(label, error.reason)),
      Effect.withSpan("DemoPlayer.fire"),
      Effect.annotateLogs({ demoEvent: event._tag })
    );

  const state = Effect.gen(function* () {
    const position = yield* Ref.get(current);
    const playing = Option.isSome(FiberHandle.unsafeGet(player));
    return {
      scenario: position.scenario,
      position: position.position,
      steps:
        position.scenario === null
          ? 0
          : (DEMO_SCENARIOS[position.scenario]?.steps.length ?? 0),
      playing,
      log: position.log,
    } satisfies DemoState;
  });

  const fire = (request: DemoFireRequest) => {
    if ("event" in request) {
      return Effect.zipRight(fireEvent(request.event), state);
    }
    const preset = DEMO_PRESETS[request.preset];
    return preset === undefined
      ? Effect.fail(
          new DemoUnavailable({ reason: `unknown preset ${request.preset}` })
        )
      : Effect.zipRight(fireEvent(preset.event, preset.label), state);
  };

  const advance = stepLock.withPermits(1)(
    Effect.gen(function* () {
      const position = yield* Ref.get(current);
      const scenario =
        position.scenario === null
          ? undefined
          : DEMO_SCENARIOS[position.scenario];
      if (scenario === undefined) {
        const event =
          DEMO_DEFAULT_EMAILS[position.defaults % DEMO_DEFAULT_EMAILS.length];
        yield* Ref.update(current, (state) => ({
          ...state,
          defaults: state.defaults + 1,
        }));
        return event === undefined ? undefined : yield* fireEvent(event);
      }
      const step = scenario.steps[position.position];
      if (step === undefined) {
        return yield* new DemoUnavailable({
          reason: `${scenario.label} is finished. Pick it again to rewind.`,
        });
      }
      yield* Ref.update(current, (state) => ({
        ...state,
        position: state.position + 1,
      }));
      yield* fireEvent(step.event);
    })
  );

  const next = Effect.zipRight(advance, state);

  const select = (name: string) =>
    DEMO_SCENARIOS[name] === undefined
      ? Effect.fail(new DemoUnavailable({ reason: `unknown scenario ${name}` }))
      : FiberHandle.clear(player).pipe(
          Effect.zipRight(
            Ref.update(current, (position) => ({
              ...position,
              scenario: name,
              position: 0,
            }))
          ),
          Effect.zipRight(state)
        );

  const remaining = (
    intervalMs: number | undefined,
    first: boolean
  ): Effect.Effect<void> =>
    Effect.gen(function* () {
      const position = yield* Ref.get(current);
      const step =
        position.scenario === null
          ? undefined
          : DEMO_SCENARIOS[position.scenario]?.steps[position.position];
      if (step === undefined) {
        return;
      }
      if (!first) {
        yield* Effect.sleep(
          Duration.millis(intervalMs ?? step.pauseMs ?? DEFAULT_INTERVAL_MS)
        );
      }
      yield* advance.pipe(Effect.catchAll(() => Effect.void));
      yield* remaining(intervalMs, false);
    });

  const play = (intervalMs: number | undefined) =>
    Effect.gen(function* () {
      const { scenario } = yield* Ref.get(current);
      if (scenario === null) {
        return yield* new DemoUnavailable({
          reason: "Pick a scenario before pressing play.",
        });
      }
      yield* FiberHandle.run(player, remaining(intervalMs, true));
      return yield* state;
    });

  const stop = Effect.zipRight(FiberHandle.clear(player), state);

  return { fire, next, play, select, state, stop };
});

export type DemoPlayer = Effect.Effect.Success<typeof makeDemoPlayer>;
