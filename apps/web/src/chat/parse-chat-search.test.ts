import { expect, test } from "bun:test";
import { parseChatSearch } from "./parse-chat-search";

test("permalink timestamps retain all digits, including trailing zeroes", () => {
  expect(
    parseChatSearch("?message=1792394100.000000&thread=1792394100.123456")
  ).toEqual({ message: "1792394100.000000", thread: "1792394100.123456" });
  expect(parseChatSearch("?message=%221792394100.000000%22")).toEqual({
    message: "1792394100.000000",
  });
});
