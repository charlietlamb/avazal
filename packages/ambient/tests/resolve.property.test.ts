import { describe, expect, test } from "bun:test";
import { Probability } from "@avazal/schema/ai/probability";
import {
  type Classification,
  MessageType,
} from "@avazal/schema/ambient/classification";
import { DEFAULT_AMBIENT_POLICY } from "@avazal/schema/ambient/policy";
import type { VerdictReason } from "@avazal/schema/ambient/verdict";
import { assertProperty } from "@avazal/testing/property/runs";
import { FastCheck } from "effect";
import { resolve, type ViewerFacts } from "../src/domain/priority/resolve";
import { label } from "./label-fixture";

const { asksAction } = DEFAULT_AMBIENT_POLICY.thresholds;

const probability = FastCheck.double({ min: 0, max: 1, noNaN: true });

const below = FastCheck.double({
  min: 0,
  max: asksAction,
  maxExcluded: true,
  noNaN: true,
});

const viewerFacts: FastCheck.Arbitrary<ViewerFacts> = FastCheck.record({
  author: FastCheck.constantFrom("teammate", "external", "guest", "app"),
  direct: FastCheck.boolean(),
  duplicate: FastCheck.boolean(),
  owner: FastCheck.boolean(),
  shared: FastCheck.boolean(),
  thread: FastCheck.boolean(),
});

const labelWith = (asks: FastCheck.Arbitrary<number | undefined>) =>
  FastCheck.record({
    type: FastCheck.constantFrom(...MessageType.literals),
    incidentP: FastCheck.option(probability, { nil: undefined }),
    asksActionP: asks,
  }).map(
    ({ type, incidentP, asksActionP }): Classification =>
      label({ type, incidentP, asksActionP })
  );

const anyLabel = labelWith(FastCheck.option(probability, { nil: undefined }));

const fromCustomer = (facts: ViewerFacts) =>
  facts.shared && (facts.author === "external" || facts.author === "guest");

const asks = (given: Classification) => (given.asksActionP ?? 0) >= asksAction;

const merged = (facts: ViewerFacts): ViewerFacts => ({
  ...facts,
  direct: facts.direct || facts.thread,
  thread: false,
});

const beforeSplit = (reason: VerdictReason): VerdictReason =>
  reason === "thread_ask" ? "direct_ask" : reason;

describe("owed", () => {
  test("OW-01: owed is set exactly when a direct, thread or customer ask holds", () => {
    assertProperty(
      FastCheck.property(anyLabel, viewerFacts, (given, facts) => {
        const expected =
          (facts.direct && asks(given)) ||
          (facts.thread && asks(given)) ||
          (fromCustomer(facts) && (asks(given) || given.type === "bug"));
        expect(resolve(given, facts).owed !== null).toBe(expected);
      })
    );
  });

  test("OW-02: splitting thread out of direct changes no non-customer priority or reason", () => {
    assertProperty(
      FastCheck.property(
        anyLabel,
        viewerFacts.filter((facts) => !fromCustomer(facts)),
        (given, facts) => {
          const split = resolve(given, facts);
          const before = resolve(given, merged(facts));
          expect(split.priority).toBe(before.priority);
          expect(beforeSplit(split.reason)).toBe(before.reason);
        }
      )
    );
  });

  test("OW-06: an ask just under the threshold is owed only as a customer bug", () => {
    assertProperty(
      FastCheck.property(labelWith(below), viewerFacts, (given, facts) => {
        expect(resolve(given, facts).owed).toBe(
          fromCustomer(facts) && given.type === "bug" ? "customer" : null
        );
      })
    );
  });

  test("OW-06: the largest probability under the threshold is not owed", () => {
    const justUnder = Probability.make(asksAction - Number.EPSILON);
    expect(
      resolve(label({ type: "request", asksActionP: justUnder }), {
        author: "teammate",
        direct: true,
        duplicate: false,
        owner: false,
        shared: false,
        thread: true,
      }).owed
    ).toBeNull();
  });
});
