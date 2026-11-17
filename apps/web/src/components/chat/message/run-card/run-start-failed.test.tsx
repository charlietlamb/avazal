import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { failureMessage } from "@/agents/agent-failure";
import { ApiError } from "@/lib/network/api";
import { RunStartFailed } from "./run-start-failed";

test("device image rejection is retained verbatim in the inline start failure", () => {
  const message =
    "Images aren't supported for runs on a teammate's computer yet.";
  const error = new ApiError("/v1/agents/devices/adev_mac/runs", 400, {
    _tag: "AgentRejected",
    reason: "rejected",
    message,
  });
  const reason = failureMessage(error);
  expect(reason).toBe(message);
  const html = renderToStaticMarkup(
    <RunStartFailed
      failure={{ _tag: "Failed", reason, retry: () => undefined }}
    />
  );
  expect(html).toContain('role="alert"');
  expect(html).toContain(message.replaceAll("'", "&#x27;"));
  expect(html).toContain("Retry");
});

test("empty or malformed rejection bodies still give an inline recovery message", () => {
  for (const body of [null, {}, { message: null }]) {
    const html = renderToStaticMarkup(
      <RunStartFailed
        failure={{
          _tag: "Failed",
          reason: failureMessage(new ApiError("/device", 400, body)),
          retry: () => undefined,
        }}
      />
    );
    expect(html).toContain("Try again in a moment.");
  }
});
