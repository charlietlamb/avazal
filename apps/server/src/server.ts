import { defaultTeardown, type Teardown } from "@effect/platform/Runtime";
import { BunRuntime } from "@effect/platform-bun";
import { Cause, Exit } from "effect";
import { main } from "./app";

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

BunRuntime.runMain(main, { disablePrettyLogger: true, teardown: keepWatching });
