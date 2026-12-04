import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { Effect, Layer } from "effect";
import { type JudgeDecision, LinkJudge } from "../../src/links/judge";
import { judgeInputHash } from "../../src/links/judge-cache";

interface Entry {
  readonly decision: JudgeDecision;
  readonly key: string;
}

const entriesOf = (path: string) =>
  readFileSync(path, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as Entry);

export const cacheSpend = (dir: string, include = (_name: string) => true) =>
  (existsSync(dir) ? readdirSync(dir) : [])
    .filter(include)
    .flatMap((name) => entriesOf(join(dir, name)))
    .reduce(
      (sum, entry) => ({
        usd: sum.usd + entry.decision.costUsd,
        calls: sum.calls + 1,
      }),
      { usd: 0, calls: 0 }
    );

export const diskCachedJudge = (path: string) =>
  Layer.effect(
    LinkJudge,
    Effect.gen(function* () {
      const inner = yield* LinkJudge;
      mkdirSync(dirname(path), { recursive: true });
      const store = new Map<string, JudgeDecision>(
        existsSync(path)
          ? entriesOf(path).map((entry) => [entry.key, entry.decision])
          : []
      );
      return LinkJudge.of({
        model: inner.model,
        decide: (state, questions) => {
          const key = judgeInputHash(inner.model, state, questions);
          const hit = store.get(key);
          return hit
            ? Effect.succeed({ ...hit, cached: true })
            : inner.decide(state, questions).pipe(
                Effect.tap((decision) =>
                  Effect.sync(() => {
                    store.set(key, decision);
                    appendFileSync(
                      path,
                      `${JSON.stringify({ key, decision })}\n`
                    );
                  })
                )
              );
        },
      });
    })
  );
