import { Context, type Effect } from "effect";
import type { RunRow } from "../repositories/run-rows";

export class NativeRun extends Context.Tag("@avazal/agents/NativeRun")<
  NativeRun,
  {
    readonly step: (
      row: RunRow,
      leaseOwner: string
    ) => Effect.Effect<"continue" | "done" | "wait">;
  }
>() {}
