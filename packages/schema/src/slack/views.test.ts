import { describe, expect, test } from "bun:test";
import { Either, Schema } from "effect";
import { HomeView, ModalView } from "./views";

const decode = Schema.decodeUnknownEither(ModalView);

const dataTable = {
  type: "data_table",
  caption: "Owed",
  rows: [
    [{ type: "raw_text", text: "Ask" }],
    [{ type: "raw_text", text: "Ship the export" }],
  ],
};

const modal = (title: string) => ({
  type: "modal",
  title: { type: "plain_text", text: title },
  callback_id: "settings",
  blocks: [
    {
      type: "section",
      text: { type: "mrkdwn", text: "Pick what Avazal signals" },
    },
  ],
});

describe("ModalView", () => {
  test("accepts a title of 24 characters", () => {
    expect(Either.isRight(decode(modal("a".repeat(24))))).toBe(true);
  });

  test("rejects a title over 24 characters", () => {
    expect(Either.isLeft(decode(modal("a".repeat(25))))).toBe(true);
  });

  test("rejects private metadata over 3000 characters", () => {
    expect(
      Either.isLeft(
        decode({ ...modal("Settings"), private_metadata: "x".repeat(3001) })
      )
    ).toBe(true);
  });

  test("rejects more than 100 blocks", () => {
    const [block] = modal("Settings").blocks;
    expect(
      Either.isLeft(
        decode({
          ...modal("Settings"),
          blocks: Array.from({ length: 101 }, () => block),
        })
      )
    ).toBe(true);
  });

  test("rejects a data_table, which Slack only renders in messages and Home", () => {
    expect(
      Either.isLeft(decode({ ...modal("Settings"), blocks: [dataTable] }))
    ).toBe(true);
  });
});

describe("HomeView", () => {
  test("accepts a data_table", () => {
    expect(
      Either.isRight(
        Schema.decodeUnknownEither(HomeView)({
          type: "home",
          blocks: [dataTable],
        })
      )
    ).toBe(true);
  });
});
