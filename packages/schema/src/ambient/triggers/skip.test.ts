import { describe, expect, test } from "bun:test";
import { Option } from "effect";
import type { AdmitRefusal } from "./fired";
import { skipReasonOf } from "./skip";

const refusal = (tag: AdmitRefusal["_tag"]) => ({ _tag: tag }) as AdmitRefusal;

describe("skipReasonOf", () => {
  test("names why a fire the owner should hear about was refused", () => {
    expect(
      (
        [
          "NoOwner",
          "NotAdmin",
          "Unreadable",
          "FeatureOff",
          "KeyBroken",
        ] as const
      ).map((tag) => skipReasonOf(refusal(tag)))
    ).toEqual([
      Option.some("no_owner"),
      Option.some("not_admin"),
      Option.some("unreadable"),
      Option.some("feature_off"),
      Option.some("key_broken"),
    ]);
  });

  test("keeps quiet about fires that were never going to run", () => {
    expect(
      (["Gone", "Off", "BeforeEnabled"] as const).map((tag) =>
        skipReasonOf(refusal(tag))
      )
    ).toEqual([Option.none(), Option.none(), Option.none()]);
  });
});
