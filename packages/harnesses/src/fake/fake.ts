import { Effect, Option, Schedule, Stream } from "effect";
import type {
  ExternalSession,
  Framed,
  Harness,
  SessionHarnessClient,
} from "../harness";
import { harnessError } from "../harness-error";
import type { Captain } from "../schema/harness";
import type { HarnessEvent } from "../schema/harness-event";
import { RunQuestionId, RunStepId } from "../schema/harness-event";

const TICK = "120 millis";

const END: Framed = {
  event: null,
  key: null,
  cursor: Option.none(),
  end: true,
};

const FAKE_TARGETS = [
  { id: "demo", label: "acme/demo" },
  { id: "docs", label: "acme/docs" },
];
export const FAKE_CAPTAINS: readonly Captain[] = [
  {
    id: "cap_ada",
    name: "Ada",
    avatar: { background: "#E0A033", emoji: "🦫", picture: null },
    crew: 4,
    status: "working",
  },
  {
    id: "cap_marlow",
    name: "Marlow",
    avatar: { background: null, emoji: null, picture: null },
    crew: 2,
    status: "idle",
  },
];
const ADOPTED_PROMPT = "the request from Slack";
const ADOPTED_URL = "https://agents.avazal.test/runs";
export const HIDDEN = "hidden";
const FAILING = "[fail]";

const elsewhere = new Map<string, ExternalSession[]>();

export const startElsewhere = (email: string, id: string, title: string) =>
  elsewhere.set(email, [
    {
      id,
      url: `${ADOPTED_URL}/${id}`,
      title,
      activeAt: new Date(),
      archived: false,
    },
    ...(elsewhere.get(email) ?? []),
  ]);

export const archiveElsewhere = (email: string, id: string) =>
  elsewhere.set(
    email,
    (elsewhere.get(email) ?? []).map((session) =>
      session.id === id
        ? { ...session, activeAt: new Date(), archived: true }
        : session
    )
  );

const scriptFor = (turn: number, text: string): readonly HarnessEvent[] => {
  const step = RunStepId.make(`s${turn}`);
  const part = `t${turn}`;
  const reply = `Looked into "${text}". Everything checks out.`;
  const asking = text.includes("?");
  return [
    { _tag: "StateChanged", state: "working" },
    { _tag: "StepStarted", stepId: step, kind: "read", title: "README.md" },
    { _tag: "StepOutput", stepId: step, chunk: "# Demo" },
    { _tag: "StepFinished", stepId: step, outcome: "ok" },
    ...reply.split(" ").map(
      (word, index): HarnessEvent => ({
        _tag: "TextDelta",
        partId: part,
        delta: index === 0 ? word : ` ${word}`,
      })
    ),
    { _tag: "TextDone", partId: part, text: reply },
    ...(asking
      ? ([
          {
            _tag: "Asked",
            questionId: RunQuestionId.make(`q${turn}`),
            text: "Should I open a pull request?",
            options: [
              { label: "Yes", recommended: true },
              { label: "No", recommended: false },
            ],
          },
          { _tag: "StateChanged", state: "needs_input" },
        ] as const)
      : ([
          {
            _tag: "StateChanged",
            state: text.includes(FAILING) ? "failed" : "review",
          },
        ] as const)),
  ];
};

const framesOf = (turn: number, text: string): readonly Framed[] =>
  scriptFor(turn, text).map((event, index) => ({
    event,
    key: `${turn}:${index}`,
    cursor: Option.some(`${turn}:${index}`),
  }));

const turnOf = (cursor: Option.Option<string>) =>
  Option.match(cursor, {
    onNone: () => ({ turn: 0, index: -1 }),
    onSome: (value) => {
      const [turn, index] = value.split(":").map(Number);
      return { turn: turn ?? 0, index: index ?? -1 };
    },
  });

export const fakeHarness = (): Harness => {
  const turns = new Map<string, string[]>();

  const client: SessionHarnessClient = {
    probe: Effect.succeed({
      principal: "Scripted agent",
      targets: FAKE_TARGETS,
    }),
    captains: (targetId) =>
      Effect.succeed(targetId === FAKE_TARGETS[0]?.id ? FAKE_CAPTAINS : []),
    start: (input) =>
      Effect.sync(() => {
        const id = `fake_${input.requestId}`;
        const captain = FAKE_CAPTAINS.find(
          (candidate) => candidate.id === input.captainId
        );
        turns.set(id, [
          [
            input.prompt,
            input.images.length === 0
              ? null
              : `with ${input.images.length} image`,
            captain === undefined ? null : `for ${captain.name}'s crew`,
          ]
            .filter((part) => part !== null)
            .join(" "),
        ]);
        return { id, url: null };
      }),
    find: (id) =>
      Effect.sync(() => {
        if (id.startsWith(HIDDEN)) {
          return Option.none();
        }
        if (!turns.has(id)) {
          turns.set(id, [ADOPTED_PROMPT]);
        }
        return Option.some({ id, url: `${ADOPTED_URL}/${id}` });
      }),
    recent: (requester) =>
      Effect.sync(() => {
        const sessions = elsewhere.get(requester.email) ?? [];
        for (const { id, title } of sessions) {
          if (!turns.has(id)) {
            turns.set(id, [title]);
          }
        }
        return sessions;
      }),
    events: (id, cursor) => {
      const texts = turns.get(id) ?? [];
      const from = turnOf(cursor);
      const frames = texts.flatMap((text, turn) =>
        framesOf(turn, text).filter(
          (_, index) =>
            turn > from.turn || (turn === from.turn && index > from.index)
        )
      );
      return Stream.fromIterable(frames).pipe(
        Stream.schedule(Schedule.spaced(TICK)),
        Stream.concat(Stream.make(END))
      );
    },
    send: (id, message) =>
      Effect.sync(() => {
        turns.set(id, [...(turns.get(id) ?? []), message.text]);
      }),
    cancel: (id) =>
      turns.has(id)
        ? Effect.void
        : Effect.fail(harnessError("rejected", "fake answered 404")),
  };

  return { id: "fake", http: () => Effect.succeed(client) };
};
