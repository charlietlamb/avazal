import { describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { saveResumePath, takeResumePath } from "./resume-path";

const resumeFile = () =>
  join(mkdtempSync(join(tmpdir(), "resume-path-")), "resume-path");

describe("resume path", () => {
  test("reopens the page that was showing before the update at its /w path, once", () => {
    const file = resumeFile();
    saveResumePath(file, "app://avazal/chat?conversation=C1&thread=1.2#m");
    expect(takeResumePath(file)).toBe("/w/chat?conversation=C1&thread=1.2#m");
    expect(existsSync(file)).toBe(false);
    expect(takeResumePath(file)).toBeNull();
  });

  test("a missing file launches normally", () => {
    expect(takeResumePath(resumeFile())).toBeNull();
  });

  test("ignores anything that is not an app path", () => {
    const file = resumeFile();
    writeFileSync(file, "https://evil.example/");
    expect(takeResumePath(file)).toBeNull();
    writeFileSync(file, "//evil.example/");
    expect(takeResumePath(file)).toBeNull();
  });
});
