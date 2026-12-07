import { expect, test } from "bun:test";
import { HttpServerResponse } from "@effect/platform";
import { Stream } from "effect";
import { sharedImageResponse } from "../../src/viewables/shared-image-response";

test("a shared canvas image can't run script on the API origin, even as SVG", () => {
  const response = HttpServerResponse.toWeb(
    sharedImageResponse({
      bytes: Stream.make(
        new TextEncoder().encode("<svg><script>alert(1)</script></svg>")
      ),
      contentLength: 37,
      contentRange: null,
      contentType: "image/svg+xml",
    })
  );
  expect(response.headers.get("content-security-policy")).toBe("sandbox");
  expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  expect(response.headers.get("content-length")).toBe("37");
});
