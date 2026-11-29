import { defaultTeardown, type Teardown } from "@effect/platform/Runtime";
import { BunRuntime } from "@effect/platform-bun";
import { Cause, type Effect, Exit } from "effect";

const watching = process.execArgv.includes("--watch");

const keepWatching: Teardown = (exit, onExit) => {
  if (
    watching &&
    Exit.isFailure(exit) &&
    !Cause.isInterruptedOnly(exit.cause)
  ) {
    return;
  }
  defaultTeardown(exit, onExit);
};

export const runServer = <E>(effect: Effect.Effect<unknown, E>) =>
  BunRuntime.runMain(effect, {
    disablePrettyLogger: true,
    teardown: keepWatching,
  });
