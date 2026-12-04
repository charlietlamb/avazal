import { expect } from "bun:test";
import { Effect } from "effect";
import { addPeople } from "../bench/spike-data";
import { readCursor } from "../src/postgres/page";
import { EventStore, Viewer } from "../src/store";
import { createdEvent, eventInput } from "./postgres-fixture";

const source = "src_pagination";
const person = "per_pagination";
const actor = "test:user:pagination";
const occurredAt = "2025-01-10T00:00:00.123456Z";

export const keysetPagination = Effect.gen(function* () {
  const store = yield* EventStore;
  const { orgId } = yield* Viewer;
  yield* addPeople([
    { orgId, personId: person, displayName: "Pagination", actorKeys: [actor] },
  ]);
  const start = yield* store.append(source, [
    eventInput("tied-first", { actor, occurredAt }),
    eventInput("tied-second", { actor, occurredAt }),
  ]);
  const [high, low] = start.items
    .map(createdEvent)
    .sort((a, b) => (a.id < b.id ? 1 : -1));
  const search = yield* store.search({ limit: 1, source });
  const timeline = yield* store.timeline({ limit: 1, person });
  expect(search.items.map(({ id }) => id)).toEqual([high.id]);
  expect(timeline.items.map(({ latest }) => latest.id)).toEqual([high.id]);
  expect(search.nextCursor).toBeString();
  expect(timeline.nextCursor).toBeString();
  const asOfSeq = Math.max(high.seq, low.seq);
  expect(yield* readCursor(search.nextCursor ?? undefined)).toMatchObject({
    id: high.id,
    asOfSeq,
    occurredAt,
  });
  expect(yield* readCursor(timeline.nextCursor ?? undefined)).toMatchObject({
    id: high.id,
    asOfSeq,
  });

  const backdated = eventInput("backdated", {
    actor,
    occurredAt: "2025-01-09T00:00:00Z",
  });
  const latest = eventInput("state-update", {
    subject: low.subject,
    occurredAt: "2025-01-11T00:00:00Z",
  });
  const late = yield* store.append(source, [backdated, latest]);
  const backdatedEvent = createdEvent(late.items[0]);
  const latestEvent = createdEvent(late.items[1]);
  expect(backdatedEvent.seq).toBeGreaterThan(asOfSeq);

  const searchNext = yield* store.search({
    cursor: search.nextCursor ?? undefined,
    limit: 2,
    source,
  });
  const timelineNext = yield* store.timeline({
    cursor: timeline.nextCursor ?? undefined,
    limit: 2,
    person,
  });
  expect(searchNext.items.map(({ id }) => id)).toEqual([low.id]);
  expect(timelineNext.items.map(({ latest }) => latest.id)).toEqual([low.id]);
  expect(searchNext.nextCursor).toBeNull();
  expect(timelineNext.nextCursor).toBeNull();

  const freshSearch = yield* store.search({ source });
  const freshTimeline = yield* store.timeline({ person });
  expect(freshSearch.items.map(({ id }) => id)).toEqual([
    latestEvent.id,
    high.id,
    low.id,
    backdatedEvent.id,
  ]);
  expect(freshTimeline.items.map(({ latest }) => latest.id)).toEqual([
    high.id,
    latestEvent.id,
    backdatedEvent.id,
  ]);
});
