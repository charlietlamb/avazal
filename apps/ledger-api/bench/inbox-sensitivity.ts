import { InboxSettings } from "@avazal/ledger/schema/inbox-settings";
import { Effect, Option, Schema } from "effect";
import type { Transport } from "./ledger-transport";
import { measureWriteCycle } from "./ledger-writes";
import type { Runs, Statements } from "./measure";
import { rpc } from "./read-builders";
import { writeRpc } from "./write-steps";

const decode = Schema.decodeUnknownOption(Schema.parseJson(InboxSettings));

export const inboxSettingsRead = {
  ...rpc("inbox.settings", {}, "inbox.settings default", { session: true }),
  payloadOf: (text: string) => {
    const found = decode(text);
    return Option.isSome(found) &&
      found.value.sensitivity === "quiet" &&
      found.value.note === "" &&
      Object.keys(found.value.picks).length === 0
      ? text
      : undefined;
  },
};

export const measureInboxSensitivity = (
  send: Transport,
  runs: Runs,
  record: Statements
) =>
  measureWriteCycle(
    send,
    (step, turn) =>
      Effect.gen(function* () {
        const sensitivity = turn % 2 === 0 ? "all" : "balanced";
        const note = "";
        const written = yield* step(
          writeRpc("inbox.tune", { sensitivity, note })
        );
        const saved = yield* step(
          writeRpc("inbox.settings", {}, "inbox.settings saved")
        );
        for (const { text } of [written, saved]) {
          const found = decode(text);
          if (
            Option.isNone(found) ||
            found.value.sensitivity !== sensitivity ||
            found.value.note !== note ||
            Object.keys(found.value.picks).length !== 0
          ) {
            return yield* Effect.dieMessage("Inbox sensitivity was not saved");
          }
        }
      }),
    runs,
    record
  );
