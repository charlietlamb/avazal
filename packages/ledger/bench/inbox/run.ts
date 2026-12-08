import { mkdir, writeFile } from "node:fs/promises";
import { aboutCode, asksAction, important } from "@avazal/asks/ask-questions";
import { Jev } from "@avazal/jev/jev";
import { makeJev } from "@avazal/jev/jev-live";
import { FetchHttpClient } from "@effect/platform";
import { DateTime, Effect, Option } from "effect";
import { judgedText } from "../../src/asks/judge/judged-text";
import { NOTE_QUESTIONS, picksOf } from "../../src/inbox/note-picks";
import { LedgerJevConfig } from "../../src/links/judge/link-judge-live";
import { CASES, type Case, eventOf, PREFERENCES } from "./cases";

const rate = (found: Case) =>
  Effect.flatMap(Jev, (jev) =>
    jev.ask(
      { asksAction, important, aboutCode },
      { message: judgedText(eventOf(found)) }
    )
  ).pipe(Effect.map(({ answers }) => ({ id: found.id, ...answers })));

const compile = ([name, note]: readonly [string, string]) =>
  Effect.flatMap(Jev, (jev) => jev.ask(NOTE_QUESTIONS, { note })).pipe(
    Effect.map(({ answers }) => [name, picksOf(answers)] as const)
  );

const main = Effect.gen(function* () {
  const config = yield* LedgerJevConfig;
  if (Option.isNone(config)) {
    return yield* Effect.dieMessage("set TYPESAFE_API_KEY");
  }
  const jev = yield* makeJev(config.value);
  const [results, picks] = yield* Effect.all([
    Effect.forEach(CASES, rate, { concurrency: 6 }),
    Effect.forEach(Object.entries(PREFERENCES), compile),
  ]).pipe(Effect.provideService(Jev, jev));
  const stamp = DateTime.formatIso(yield* DateTime.now).replaceAll(":", "-");
  const dir = new URL("./results/", import.meta.url);
  yield* Effect.promise(() => mkdir(dir, { recursive: true }));
  const body = {
    model: config.value.model,
    picks: Object.fromEntries(picks),
    results,
  };
  yield* Effect.promise(() =>
    writeFile(new URL(`${stamp}.json`, dir), JSON.stringify(body, null, 2))
  );
  yield* Effect.logInfo(`wrote results/${stamp}.json`);
});

Effect.runPromise(main.pipe(Effect.provide(FetchHttpClient.layer)));
