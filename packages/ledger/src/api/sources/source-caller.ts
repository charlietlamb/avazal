import { Effect } from "effect";
import { CredentialRefused } from "../../schema/api-errors";
import { Caller } from "../caller";

export const sourceCaller = Effect.flatMap(Caller, (caller) =>
  caller.credential === "run"
    ? Effect.fail(
        new CredentialRefused({
          hint: "Agent runs can't see or manage sources. Use an avl_ key, or sign in.",
        })
      )
    : Effect.succeed(caller)
);
