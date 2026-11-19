import { expect, test } from "bun:test";
import { Schema } from "effect";
import { TaskComments, TaskCommentThread } from "./comments";

test("reads old desktop comment pages and writes the legacy flag alongside the cursor", () => {
  const decode = Schema.decodeUnknownSync(TaskCommentThread);
  const encode = Schema.encodeSync(TaskCommentThread);
  expect(decode({ messages: [], more: true })).toMatchObject({
    nextCursor: null,
    hasMore: true,
  });
  expect(
    encode({ messages: [], cursor: "2", nextCursor: "1", hasMore: true })
  ).toEqual({
    messages: [],
    cursor: "2",
    nextCursor: "1",
    hasMore: true,
    more: true,
  });
});

test("fallback comment responses remain readable by installed desktop clients", () => {
  const fields = { messages: [], members: [] };
  const legacy = { ...fields, more: false };
  const current = { ...fields, nextCursor: null, hasMore: false };
  expect(Schema.decodeUnknownSync(TaskComments)(legacy)).toEqual(current);
  expect(Schema.encodeSync(TaskComments)(current)).toEqual({
    ...current,
    more: false,
  });
});
