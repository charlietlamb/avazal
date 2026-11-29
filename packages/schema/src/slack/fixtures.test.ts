import { describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { Either, type ParseResult, Schema } from "effect";
import { BotMessage } from "./messages";
import { HomeView, ModalView } from "./views";

const FIXTURES = join(import.meta.dir, "../../../slack/fixtures/blocks");

const strict = { onExcessProperty: "error" } as const;

const outcome = (decoded: Either.Either<unknown, ParseResult.ParseError>) =>
  Either.match(decoded, { onLeft: String, onRight: () => "ok" });

const decodeFixture = (name: string, fixture: unknown) => {
  if (name.startsWith("home")) {
    return outcome(Schema.decodeUnknownEither(HomeView, strict)(fixture));
  }
  if (name.startsWith("modal")) {
    return outcome(Schema.decodeUnknownEither(ModalView, strict)(fixture));
  }
  return outcome(Schema.decodeUnknownEither(BotMessage, strict)(fixture));
};

describe("D0 Block Kit fixtures", () => {
  const names = readdirSync(FIXTURES).filter((name) => name.endsWith(".json"));

  test("there are fixtures for Home, modals and DMs", () => {
    expect(names.some((name) => name.startsWith("home"))).toBe(true);
    expect(names.some((name) => name.startsWith("modal"))).toBe(true);
    expect(names.some((name) => name.startsWith("dm"))).toBe(true);
  });

  test.each(names)("%s decodes", async (name) => {
    const fixture: unknown = await Bun.file(join(FIXTURES, name)).json();
    expect(decodeFixture(name, fixture)).toBe("ok");
  });
});
