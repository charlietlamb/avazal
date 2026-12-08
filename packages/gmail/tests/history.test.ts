import { expect, test } from "bun:test";
import { foldHistory } from "../src/messages/history";

test("an inbox relabel cannot turn a history addition into inbound provenance", () => {
  const message = { id: "added-and-moved" };
  const result = foldHistory([
    { id: "100", messagesAdded: [{ message }, { message: { id: "fresh" } }] },
    { id: "101", labelsAdded: [{ message, labelIds: ["INBOX"] }] },
    {
      id: "102",
      labelsAdded: [{ message: { id: "fresh" }, labelIds: ["STARRED"] }],
    },
  ]);

  expect(result.upserted).toEqual(["added-and-moved", "fresh"]);
  expect(result.additions).toEqual(new Map([["fresh", "100"]]));
  expect(result.relabeled).toEqual([]);
});
