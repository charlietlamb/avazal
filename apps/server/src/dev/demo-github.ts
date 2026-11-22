import type { DemoEventOf } from "@avazal/schema/dev/demo";
import { Config, Effect, Option } from "effect";
import { DemoUnavailable } from "./demo-errors";

const unavailable = (reason: string) => new DemoUnavailable({ reason });

const failure = (status: number, pull: number) =>
  unavailable(
    status === 409
      ? `#${pull} is already merged. Reset the demo to replay it.`
      : `The GitHub fake answered ${status} for #${pull}.`
  );

export const makeDemoGithub = Effect.gen(function* () {
  const control = yield* Config.option(Config.string("E2E_GITHUB_CONTROL_URL"));

  const merge = ({ pull }: DemoEventOf<"Merge">) =>
    Option.match(control, {
      onNone: () =>
        Effect.fail(unavailable("The demo stack has no GitHub fake running.")),
      onSome: (url) =>
        Effect.tryPromise({
          try: () =>
            fetch(`${url}/control/merge?number=${pull}`, { method: "POST" }),
          catch: () => unavailable(`No GitHub fake on ${url}.`),
        }).pipe(
          Effect.filterOrFail(
            (response) => response.ok,
            (response) => failure(response.status, pull)
          ),
          Effect.asVoid
        ),
    });

  return { merge };
});
