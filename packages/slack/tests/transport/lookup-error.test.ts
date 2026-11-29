import { expect, test } from "bun:test";
import { RateLimited } from "@avazal/schema/providers/errors";
import { Duration } from "effect";
import {
  lookupError,
  readError,
  SlackApiError,
} from "../../src/transport/wire";

test("a lookup Slack refuses for good is not visible, not transient", () => {
  for (const error of ["channel_not_found", "file_not_found", "not_visible"]) {
    const mapped = lookupError(
      new SlackApiError({ method: "conversations.replies", error })
    );
    expect(mapped._tag).toBe("ProviderNotVisible");
  }
});

test("other lookup failures keep their read mapping", () => {
  const unknown = new SlackApiError({
    method: "conversations.replies",
    error: "something_new",
  });
  expect(lookupError(unknown)).toEqual(readError(unknown));
  const limited = new RateLimited({ retryAfter: Duration.seconds(5) });
  expect(lookupError(limited)._tag).toBe("RateLimited");
});

test("a Slack API error names its method and code", () => {
  expect(
    new SlackApiError({ method: "files.info", error: "file_deleted" }).message
  ).toBe("files.info file_deleted");
});
