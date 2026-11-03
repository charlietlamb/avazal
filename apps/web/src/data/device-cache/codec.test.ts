import { describe, expect, test } from "bun:test";
import { decodeData, encodeData } from "@/data/device-cache/codec";

describe("device cache codec", () => {
  test("round-trips plain data and keeps dates as dates", () => {
    const value = {
      rows: [{ id: "a", at: new Date("2026-11-02T10:00:00.000Z") }],
      empty: null,
      count: 3,
    };
    const text = encodeData(value);
    expect(text).not.toBeNull();
    const back = decodeData(text ?? "") as typeof value;
    expect(back).toEqual(value);
    expect(back.rows[0]?.at).toBeInstanceOf(Date);
  });

  test("refuses data holding class instances it could not restore", () => {
    class Label {
      readonly name = "x";
    }
    expect(encodeData({ label: new Label() })).toBeNull();
    expect(encodeData({ ids: new Set(["a"]) })).toBeNull();
  });
});
