import { Effect, Layer, Option } from "effect";
import { Directory } from "../../src/api/directory";
import {
  type JudgeQuestion,
  LinkJudge,
  NoLinkJudge,
} from "../../src/links/judge/link-judge";

export const EmptyDirectory = Layer.succeed(
  Directory,
  Directory.of({
    role: () => Effect.succeedNone,
    members: () => Effect.succeed({ items: [] }),
    settings: () => Effect.die("unused"),
    apps: () => Effect.die("unused"),
  })
);

export const NoJudge = Layer.merge(NoLinkJudge, EmptyDirectory);

export const scriptedJudge = (
  answer: (
    state: unknown,
    questions: readonly JudgeQuestion[]
  ) => Record<string, number>
) =>
  Layer.merge(
    Layer.succeed(
      LinkJudge,
      Option.some({
        model: "scripted",
        decide: (state: unknown, questions: readonly JudgeQuestion[]) =>
          Effect.succeed({
            model: "scripted",
            answers: answer(state, questions),
          }),
      })
    ),
    EmptyDirectory
  );
