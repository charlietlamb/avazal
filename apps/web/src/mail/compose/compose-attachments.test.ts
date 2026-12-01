import { describe, expect, test } from "bun:test";
import {
  admitFiles,
  attachmentChips,
  contentTypeOf,
  isUploading,
  type PendingUpload,
  reduceUploads,
  uploadedLabel,
} from "@/mail/compose/compose-attachments";

const MB = 1024 * 1024;
const file = (name: string, size: number, type = "application/pdf") => ({
  name,
  size,
  type,
});

const uploading = (id: string, size = 10): PendingUpload => ({
  id,
  filename: `${id}.pdf`,
  size,
  state: { _tag: "Uploading", progress: 0 },
});

describe("admitFiles", () => {
  test("blocks only the file that is over the limit on its own", () => {
    expect(
      admitFiles(
        [file("deck.pdf", 2 * MB), file("walkthrough.mov", 31 * MB)],
        []
      ).map(({ file: picked, problem }) => [picked.name, problem])
    ).toEqual([
      ["deck.pdf", null],
      ["walkthrough.mov", "31 MB is over the 25 MB limit"],
    ]);
  });

  test("blocks a file that would push the email over the limit", () => {
    expect(
      admitFiles([file("b.pdf", 9 * MB), file("c.pdf", 1 * MB)], [10 * MB]).map(
        ({ problem }) => problem
      )
    ).toEqual(["9 MB would take this email over 25 MB", null]);
  });
});

describe("reduceUploads", () => {
  test("tracks progress, failure, and settling per upload", () => {
    const added = reduceUploads([], {
      type: "added",
      uploads: [uploading("a"), uploading("b")],
    });
    const progressed = reduceUploads(added, {
      type: "progressed",
      id: "a",
      progress: 0.64,
    });
    const failed = reduceUploads(progressed, {
      type: "failed",
      id: "b",
      message: "Couldn't upload. Try again.",
    });
    const settled = reduceUploads(failed, { type: "settled", id: "a" });

    expect(progressed.map(({ state }) => state)).toEqual([
      { _tag: "Uploading", progress: 0.64 },
      { _tag: "Uploading", progress: 0 },
    ]);
    expect(isUploading(failed)).toBe(true);
    expect(settled).toEqual([
      {
        id: "b",
        filename: "b.pdf",
        size: 10,
        state: { _tag: "Failed", message: "Couldn't upload. Try again." },
      },
    ]);
    expect(isUploading(settled)).toBe(false);
  });
});

describe("attachment chips", () => {
  test("lists uploaded attachments before pending uploads", () => {
    expect(
      attachmentChips(
        [
          {
            key: "org/org_1/att_1",
            filename: "deck.pdf",
            contentType: "application/pdf",
            size: 5,
          },
        ],
        [uploading("b")]
      ).map(({ id, state }) => [id, state._tag])
    ).toEqual([
      ["org/org_1/att_1", "Ready"],
      ["b", "Uploading"],
    ]);
  });

  test("falls back to octet-stream for an unknown type", () => {
    expect(contentTypeOf(file("x", 1, ""))).toBe("application/octet-stream");
    expect(contentTypeOf(file("x", 1, "image/png"))).toBe("image/png");
  });
});

describe("uploadedLabel", () => {
  test("shares the unit when both sizes use it", () => {
    expect(uploadedLabel(3.8 * MB, 1.2 / 3.8)).toBe("1.2 of 3.8 MB");
  });

  test("keeps both units when they differ", () => {
    expect(uploadedLabel(1.5 * MB, 0.5)).toBe("768 KB of 1.5 MB");
  });
});
