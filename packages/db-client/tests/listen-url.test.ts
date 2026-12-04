import { describe, expect, test } from "bun:test";
import { Redacted } from "effect";
import { listenUrl } from "../src/listen-url";

const listen = (url: string) => Redacted.value(listenUrl(Redacted.make(url)));

describe("listen url", () => {
  test("bypasses the Neon pooler so LISTEN receives notifications", () => {
    expect(
      listen(
        "postgresql://user:secret@ep-empty-haze-b44ldrr5-pooler.c-6.us-east-2.aws.neon.tech/db?sslmode=require"
      )
    ).toBe(
      "postgresql://user:secret@ep-empty-haze-b44ldrr5.c-6.us-east-2.aws.neon.tech/db?sslmode=require"
    );
  });

  test("leaves direct urls alone", () => {
    expect(listen("postgres://localhost:5434/avazal")).toBe(
      "postgres://localhost:5434/avazal"
    );
  });
});
