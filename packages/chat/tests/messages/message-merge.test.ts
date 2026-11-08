import { expect, test } from "bun:test";
import {
  mergeMessage,
  showsInChannel,
} from "../../src/domain/messages/message-merge";

const at = (seconds: number) => new Date(seconds * 1000);

test("a new message is written and a stored tombstone keeps its body empty", () => {
  expect(mergeMessage(undefined, { sentAt: at(1), editedAt: null })).toBe(
    "write"
  );
  expect(
    mergeMessage(
      { sentAt: at(1), editedAt: null, deletedAt: at(5) },
      { sentAt: at(1), editedAt: at(9) }
    )
  ).toBe("metadata");
});

test("only an equal or newer version rewrites the body", () => {
  const stored = { sentAt: at(1), editedAt: at(5), deletedAt: null };
  expect(mergeMessage(stored, { sentAt: at(1), editedAt: at(5) })).toBe(
    "write"
  );
  expect(mergeMessage(stored, { sentAt: at(1), editedAt: at(7) })).toBe(
    "write"
  );
  expect(mergeMessage(stored, { sentAt: at(1), editedAt: null })).toBe(
    "thread"
  );
});

test("an equal version with the stored content only refreshes metadata", () => {
  const stored = { sentAt: at(1), editedAt: at(5), deletedAt: null };
  const equal = { sentAt: at(1), editedAt: at(5) };
  expect(mergeMessage(stored, equal, () => true)).toBe("metadata");
  expect(mergeMessage(stored, equal, () => false)).toBe("write");
  expect(
    mergeMessage(stored, { sentAt: at(1), editedAt: at(7) }, () => true)
  ).toBe("write");
  expect(
    mergeMessage(stored, { sentAt: at(1), editedAt: null }, () => true)
  ).toBe("thread");
});

test("replies show in the channel only when broadcast", () => {
  expect(showsInChannel({ id: "2", thread: null })).toBe(true);
  expect(
    showsInChannel({ id: "1", thread: { rootId: "1", broadcast: false } })
  ).toBe(true);
  expect(
    showsInChannel({ id: "2", thread: { rootId: "1", broadcast: false } })
  ).toBe(false);
  expect(
    showsInChannel({ id: "2", thread: { rootId: "1", broadcast: true } })
  ).toBe(true);
});
