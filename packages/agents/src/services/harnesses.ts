import { recogniseKey } from "@avazal/schema/agents/runs/catalog";
import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import { Config, Context, Effect, Layer, Option } from "effect";
import { capy } from "../harness/capy/capy";
import { claude } from "../harness/claude/claude";
import { cursor } from "../harness/cursor/cursor";
import { devin } from "../harness/devin/devin";
import { fakeHarness } from "../harness/fake/fake";
import type { Harness } from "../harness/harness";

export interface HarnessesShape {
  readonly get: (id: HarnessId) => Option.Option<Harness>;
  readonly recognise: (key: string) => Option.Option<Harness>;
}

export class Harnesses extends Context.Tag("@avazal/agents/Harnesses")<
  Harnesses,
  HarnessesShape
>() {}

export const harnessesOf = (list: readonly Harness[]): HarnessesShape => {
  const byId = new Map(list.map((harness) => [harness.id, harness]));
  const get = (id: HarnessId) => Option.fromNullable(byId.get(id));
  return {
    get,
    recognise: (key) =>
      Option.flatMap(Option.fromNullable(recogniseKey(key)), get),
  };
};

export const HarnessesLive = Layer.effect(
  Harnesses,
  Effect.gen(function* () {
    const scripted = yield* Config.boolean("AGENTS_SCRIPTED_HARNESS").pipe(
      Config.withDefault(false)
    );
    return Harnesses.of(
      harnessesOf([
        capy,
        cursor,
        devin,
        claude,
        ...(scripted ? [fakeHarness()] : []),
      ])
    );
  })
);
