import { expect, test } from "bun:test";
import { Either, Schema } from "effect";
import {
  ProfilePhotoRequest,
  validateProfilePhotoInput,
} from "./chat-profile-photo";

const png = (width = 512, height = 512) => {
  const bytes = new Uint8Array(33);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10]);
  const view = new DataView(bytes.buffer);
  view.setUint32(8, 13);
  view.setUint32(12, 0x49_48_44_52);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
};
const decode = Schema.decodeUnknownEither(ProfilePhotoRequest);
const upload = (bytes = png()) => ({
  _tag: "Upload",
  image: Buffer.from(bytes).toString("base64"),
  mimeType: "image/png",
});

test("profile photo decodes bounded bytes and a crop inside the image", () => {
  const decoded = decode({ ...upload(), crop: { x: 12, y: 10, width: 500 } });
  expect(
    Either.isRight(decoded) &&
      decoded.right._tag === "Upload" && [...decoded.right.image]
  ).toEqual([...png()]);
  expect(Either.isRight(decode({ _tag: "Remove" }))).toBe(true);
});

test("invalid MIME, dimensions, oversized bytes and out-of-bounds crops are rejected", () => {
  for (const value of [
    { ...upload(), mimeType: "image/svg+xml" },
    { ...upload(), mimeType: "image/jpeg" },
    upload(png(511)),
    upload(png(1025)),
    upload(new Uint8Array(5 * 1024 * 1024 + 1)),
    { ...upload(), crop: { x: 13, y: 0, width: 500 } },
    { ...upload(), crop: { x: -1, y: 0, width: 100 } },
    { ...upload(), crop: { x: 0, y: 0, width: 0 } },
    { ...upload(), image: "not base64!" },
  ]) {
    expect(Either.isLeft(decode(value))).toBe(true);
  }
});

test("bounded malformed image inputs never escape the schema as exceptions", () => {
  let state = 42;
  for (let size = 0; size < 512; size++) {
    const bytes = Uint8Array.from({ length: size }, () => {
      state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
      return state % 256;
    });
    for (const mimeType of ["image/png", "image/jpeg", "image/gif"]) {
      expect(() => decode({ ...upload(bytes), mimeType })).not.toThrow();
    }
  }
});

test("photo input rejects decoded dimension bombs before bitmap allocation", async () => {
  for (const [width, height] of [
    [100_000, 100_000],
    [8193, 1],
    [5000, 5000],
    [0, 512],
  ]) {
    expect(
      await validateProfilePhotoInput(
        new Blob([png(width, height)], { type: "image/png" })
      )
    ).toBeNull();
  }
  expect(
    await validateProfilePhotoInput(
      new Blob([png(4000, 4000)], { type: "image/png" })
    )
  ).toEqual({ width: 4000, height: 4000 });
  expect(
    await validateProfilePhotoInput(
      new Blob([png()], { type: "image/svg+xml" })
    )
  ).toBeNull();
  expect(
    await validateProfilePhotoInput(
      new Blob([new Uint8Array(10 * 1024 * 1024 + 1)], { type: "image/png" })
    )
  ).toBeNull();
});
