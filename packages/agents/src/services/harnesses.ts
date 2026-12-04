import { capy } from "@avazal/harnesses/capy/capy";
import { claude } from "@avazal/harnesses/claude/claude";
import { codex } from "@avazal/harnesses/codex/codex-agents";
import { cursor } from "@avazal/harnesses/cursor/cursor";
import { devin } from "@avazal/harnesses/devin/devin";
import { fakeHarness } from "@avazal/harnesses/fake/fake";
import type { Harness } from "@avazal/harnesses/harness";
import { hoplite } from "@avazal/harnesses/hoplite/hoplite";
import type { HarnessId } from "@avazal/harnesses/schema/harness";
import { Config, Context, Effect, Layer, Option } from "effect";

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
