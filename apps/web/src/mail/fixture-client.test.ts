import { describe, expect, test } from "bun:test";
import { createFixtureClient } from "@/mail/fixture-client";
import { FIXTURE_NOW, fixtureState } from "@/mail/fixtures";

const client = createFixtureClient(fixtureState(), () => FIXTURE_NOW);

describe("finishInMyVoice", () => {
  test("leaves an empty or whitespace body unchanged", async () => {
    expect(await client.finishInMyVoice("")).toBe("");
    expect(await client.finishInMyVoice("  \n ")).toBe("  \n ");
  });

  test("closes the last sentence and signs off", async () => {
    expect(await client.finishInMyVoice("Can we meet Tuesday")).toBe(
      "Can we meet Tuesday?\n\nThanks,\nCharlie"
    );
  });
});
