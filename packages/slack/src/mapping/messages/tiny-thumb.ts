const JPEG_START = Uint8Array.of(0xff, 0xd8, 0xff, 0xdb, 0x00, 0x84, 0x00);

/* Slack strips a shared JPEG header from thumb_tiny. The first byte picks one of these quantization table pairs (luma, then chroma). */
const QUANTIZATION = [
  "ck9WZFZHcmRdZIF5coir/7qrnZ2r//r/z////////////////////////////////////////////////////wF5gYGrlqv/urr/////////////////////////////////////////////////////////////////////////",
  "UDc8RjwyUEZBRlpVUF94yIJ4bm549a+5kcj//////////////////////////////////////////////////wFVWlp4aXjrgoLr////////////////////////////////////////////////////////////////////////",
  "NSUoLyghNS8rLzw5NT9QhVdQSUlQo3V7YYXBqsvIvqq6t9Xw///V4v/mt7r////////////O/////////////wE5PDxQRlCdV1ed/9y63P//////////////////////////////////////////////////////////////////",
  "KBweIx4ZKCMhIy0rKDA8ZEE8Nzc8e1hdSWSRgJmWj4CMiqC05sOgqtqtiozI/8va7vX///+bwf////r/5v3/+AErLS08NTx2QUF2+KWMpfj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4",
  "IBYYHBgUIBwaHCQiICYwUDQwLCwwYkZKOlB0Znp4cmZwboCQuJyAiK6KbnCg2qKuvsTO0M58muLy4MjwuMrOxgEiJCQwKjBeNDRexoRwhMbGxsbGxsbGxsbGxsbGxsbGxsbGxsbGxsbGxsbGxsbGxsbGxsbGxsbGxsbGxsbGxsbG",
  "GxIUFxQRGxcWFx4cGyAoQisoJSUoUTo9MEJgVWVkX1VdW2p4mYFqcZBzW12FtYaQnqOrratngLzJuqbHmairpAEcHh4oIyhOKytOpG5dbqSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSk",
] as const;

/* Start of frame, Huffman tables and start of scan, with zeroed dimensions at SIZE_AT. */
const FRAME =
  "/8AAEQgAAAAAAwEiAAIRAQMRAf/EAaIAAAEFAQEBAQEBAAAAAAAAAAABAgMEBQYHCAkKCxAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6AQADAQEBAQEBAQEBAAAAAAAAAQIDBAUGBwgJCgsRAAIBAgQEAwQHBQQEAAECdwABAgMRBAUhMQYSQVEHYXETIjKBCBRCkaGxwQkjM1LwFWJy0QoWJDThJfEXGBkaJicoKSo1Njc4OTpDREVGR0hJSlNUVVZXWFlaY2RlZmdoaWpzdHV2d3h5eoKDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uLj5OXm5+jp6vLz9PX29/j5+v/aAAwDAQACEQMRAD8A";
const SIZE_AT = 5;
const SIZE_BYTES = 4;
const MAX_TINY_LENGTH = 4096;

const bytes = (base64: string) =>
  Uint8Array.from(Buffer.from(base64, "base64"));

const FRAME_BYTES = bytes(FRAME);
const TABLES = QUANTIZATION.map(bytes);

export const tinyThumbJpeg = (tiny: string | undefined): string | null => {
  if (tiny === undefined || tiny.length > MAX_TINY_LENGTH) {
    return null;
  }
  const packed = bytes(tiny);
  const tables = TABLES[(packed[0] ?? 0) - 1];
  const scan = packed.subarray(1 + SIZE_BYTES);
  if (tables === undefined || scan.length === 0) {
    return null;
  }
  const frame = FRAME_BYTES.slice();
  frame.set(packed.subarray(1, 1 + SIZE_BYTES), SIZE_AT);
  const jpeg = Buffer.concat([JPEG_START, tables, frame, scan]);
  return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
};
