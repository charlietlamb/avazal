import type { RunNoticeOutcome } from "@avazal/schema/ambient/effects";
import { Context, type Effect } from "effect";
import type { RunRow } from "../repositories/run-rows";

export interface Settled {
  readonly outcome: RunNoticeOutcome;
  readonly run: RunRow;
  readonly seq: number;
}

export class RunSettled extends Context.Tag("@avazal/agents/RunSettled")<
  RunSettled,
  { readonly settled: (settled: Settled) => Effect.Effect<void> }
>() {}
