import { describe, expect, test } from "bun:test";
import { formatJson } from "@avazal/ui/lib/text/format-json";

describe("formatJson", () => {
  test("indents values by two spaces", () => {
    expect(formatJson({ a: [1, true, null] })).toEqual({
      code: '{\n  "a": [\n    1,\n    true,\n    null\n  ]\n}',
      language: "json",
    });
  });

  test("parses strings that hold JSON", () => {
    expect(formatJson('{"ok":false}')).toEqual({
      code: '{\n  "ok": false\n}',
      language: "json",
    });
  });

  test("keeps other strings as raw text", () => {
    expect(formatJson("<html>502</html>")).toEqual({
      code: "<html>502</html>",
      language: null,
    });
  });

  test("never throws on values JSON cannot hold", () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(formatJson(circular)).toEqual({
      code: "[object Object]",
      language: null,
    });
    expect(formatJson(10n).language).toBeNull();
    expect(formatJson(undefined)).toEqual({
      code: "undefined",
      language: null,
    });
  });
});
