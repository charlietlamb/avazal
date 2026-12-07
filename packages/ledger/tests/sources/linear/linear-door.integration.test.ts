import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Headers } from "@effect/platform";
import { Effect, Logger, Redacted } from "effect";
import { signLinear } from "../../../src/intake/schemes/linear";
import { makeLinearDoor } from "../../../src/sources/linear/install/linear-door";
import { intakeLayer } from "../../support/test-intake";

const SECRET = "fixture-linear-webhook-secret";
const encoder = new TextEncoder();

const delivery = (body: string, secret: string | undefined = SECRET) => {
  const bytes = encoder.encode(body);
  return {
    body: bytes,
    headers: Headers.fromInput({
      "linear-delivery": crypto.randomUUID(),
      ...(secret ? { "linear-signature": signLinear(secret, bytes) } : {}),
    }),
  };
};

const issue = (type: string) =>
  JSON.stringify({
    type,
    action: "create",
    organizationId: "org-nobody-installed",
    data: { teamId: "team-eng", identifier: "ENG-1" },
  });

const logsOf = (body: string, secret?: string) =>
  Effect.gen(function* () {
    const logs: Record<string, unknown>[] = [];
    const receive = yield* makeLinearDoor(Redacted.make(SECRET));
    yield* receive(delivery(body, secret)).pipe(
      Effect.ignore,
      Effect.provide(
        Logger.add(
          Logger.make(({ message, annotations }) => {
            logs.push({
              message: [message].flat().join(" "),
              ...Object.fromEntries(annotations),
            });
          })
        )
      )
    );
    return logs;
  });

it.live(intakeLayer)("Linear door", (test) => {
  test.effect("logs a refused delivery with its reason", () =>
    Effect.map(logsOf(issue("Issue"), "wrong-secret"), (logs) =>
      expect(logs).toContainEqual(
        expect.objectContaining({
          message: "Delivery refused",
          door: "linear",
          reason: "SignatureRejected: signature",
          organizationId: "org-nobody-installed",
        })
      )
    )
  );

  test.effect("logs each dropped delivery with why it was dropped", () =>
    Effect.gen(function* () {
      expect(yield* logsOf("not json")).toContainEqual(
        expect.objectContaining({
          message: "Delivery dropped",
          door: "linear",
          reason: "undecodable",
        })
      );
      expect(yield* logsOf(issue("Reaction"))).toContainEqual(
        expect.objectContaining({
          message: "Delivery dropped",
          door: "linear",
          reason: "untracked type",
          type: "Reaction",
        })
      );
      expect(yield* logsOf(issue("Issue"))).toContainEqual(
        expect.objectContaining({
          message: "Delivery dropped",
          door: "linear",
          reason: "no recording team",
          organizationId: "org-nobody-installed",
        })
      );
    })
  );
});
