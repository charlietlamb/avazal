import { expect, test } from "bun:test";
import { tsToDate } from "@/chat/message-ts";

test("reads a Slack message ts as its send time", () => {
  expect(tsToDate("1792900900.000100")).toEqual(new Date(1_792_900_900_000));
  expect(tsToDate("not-a-ts")).toBeNull();
});
