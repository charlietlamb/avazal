import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import { Config, Context, Effect, Layer, Option } from "effect";
import { capy } from "../harness/capy/capy";
import { claude } from "../harness/claude/claude";
import { codex } from "../harness/codex/codex-agents";
import { cursor } from "../harness/cursor/cursor";
import { devin } from "../harness/devin/devin";
import { fakeHarness } from "../harness/fake/fake";
import type { Harness } from "../harness/harness";
import { hoplite } from "../harness/hoplite/hoplite";

export interface HarnessesShape {
  readonly get: (id: HarnessId) => Option.Option<Harness>;
}

export class Harnesses extends Context.Tag("@avazal/agents/Harnesses")<
  Harnesses,
  HarnessesShape
>() {}

export const harnessesOf = (list: readonly Harness[]): HarnessesShape => {
  const byId = new Map(list.map((harness) => [harness.id, harness]));
  return { get: (id) => Option.fromNullable(byId.get(id)) };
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
        codex,
        hoplite,
        ...(scripted ? [fakeHarness()] : []),
      ])
    );
  })
);
