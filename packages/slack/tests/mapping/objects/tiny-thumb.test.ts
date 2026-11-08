import { describe, expect, test } from "bun:test";
import { tinyThumbJpeg } from "../../../src/mapping/messages/tiny-thumb";

const WIDE_1600_900 = "AwAbADCOiiitTMKKKKACiiigAooooAKKKKACiiigD//Z";
const TALL_300_2400 = "AwAwAAaKiiimbhRRRQAUUUUAf//Z";
const DATA_URI = "data:image/jpeg;base64,";
const SOF0 = [0xff, 0xc0];

const jpegOf = (uri: string | null) => {
  expect(uri?.startsWith(DATA_URI)).toBe(true);
  return Uint8Array.from(
    Buffer.from((uri ?? "").slice(DATA_URI.length), "base64")
  );
};

const frameSize = (jpeg: Uint8Array) => {
  const at = jpeg.findIndex(
    (byte, index) => byte === SOF0[0] && jpeg[index + 1] === SOF0[1]
  );
  const view = new DataView(jpeg.buffer, at + 5, 4);
  return { height: view.getUint16(0), width: view.getUint16(2) };
};

describe("tinyThumbJpeg", () => {
  test("rebuilds Slack's thumb_tiny into a whole JPEG at the preview's size", () => {
    const wide = jpegOf(tinyThumbJpeg(WIDE_1600_900));
    const tall = jpegOf(tinyThumbJpeg(TALL_300_2400));
    expect([
      [...wide.subarray(0, 2)],
      [...wide.subarray(-2)],
      frameSize(wide),
      frameSize(tall),
    ]).toEqual([
      [0xff, 0xd8],
      [0xff, 0xd9],
      { height: 27, width: 48 },
      { height: 48, width: 6 },
    ]);
  });

  test("ignores missing, unknown or empty previews", () => {
    expect([
      tinyThumbJpeg(undefined),
      tinyThumbJpeg(""),
      tinyThumbJpeg(Buffer.from([9, 0, 1, 0, 1, 1]).toString("base64")),
      tinyThumbJpeg(Buffer.from([3, 0, 1, 0, 1]).toString("base64")),
      tinyThumbJpeg("A".repeat(5000)),
    ]).toEqual([null, null, null, null, null]);
  });
});
