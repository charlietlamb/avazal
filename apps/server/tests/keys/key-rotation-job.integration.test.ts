import { expect } from "bun:test";
import { Keyring } from "@avazal/crypto/keys/keyring";
import { mailScope } from "@avazal/crypto/scopes/scope";
import { Outcome } from "@avazal/jobs";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { Effect } from "effect";
import { KeyLifecycle } from "../../src/keys/key-lifecycle";
import { ApiHarness } from "../api-client";
import { messagesOf } from "../security/sealed-mail";
import { keysOf, rawMessages, syncedMailbox } from "./key-probes";

it.live(ApiHarness, 180_000)("key rotation job", (it) => {
  it.effect(
    "rotating a mailbox key through the worker reseals every row and keeps the old key until other caches expire",
    () =>
      Effect.gen(function* () {
        const { accountId } = yield* syncedMailbox("rotatejob", [
          "Board pack",
          "Board minutes",
        ]);
        const scope = mailScope(accountId);
        const keyring = yield* Keyring;
        const old = (yield* keyring.forScope(scope)).current.id;
        const keys = yield* KeyLifecycle;

        yield* keys.rotate(scope);
        yield* eventually(
          rawMessages(accountId, old),
          (onOldKey) => onOldKey === 0
        );
        const current = (yield* keyring.forScope(scope)).current.id;
        const handled = yield* keys.handle({
          _tag: "RotateScopeKey",
          scope,
          keyId: old,
        });
        const malformed = yield* keys.handle({
          _tag: "RotateScopeKey",
          scope: "nope",
          keyId: "nope",
        });
        const notRetired = yield* keys.handle({
          _tag: "RotateScopeKey",
          scope,
          keyId: current,
        });

        expect({
          handled: handled._tag,
          malformed,
          notRetired,
          keys: (yield* keysOf(scope)).map((key) => [
            key.id,
            key.retired,
            key.destroyed,
          ]),
          onNewKey: yield* rawMessages(accountId, current),
          subjects: (yield* messagesOf(accountId))
            .map((row) => row.subject)
            .sort(),
        }).toEqual({
          handled: "Defer",
          malformed: Outcome.Done(),
          notRetired: Outcome.Done(),
          keys: [
            [old, true, false],
            [current, false, false],
          ],
          onNewKey: 2,
          subjects: ["Board minutes", "Board pack"],
        });
      })
  );
});
