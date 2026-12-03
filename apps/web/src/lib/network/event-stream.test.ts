import { describe, expect, test } from "bun:test";
import {
  connectEventStream,
  type EventStreamSource,
  type StreamPresence,
} from "@/lib/network/event-stream";

const CONNECTING = 0;
const OPEN = 1;
const CLOSED = 2;

type FakeSource = Omit<EventStreamSource, "readyState"> & {
  closed: boolean;
  listeners: Map<string, (event: MessageEvent) => void>;
  readyState: number;
};

const harness = (presence?: StreamPresence) => {
  const sources: FakeSource[] = [];
  const timers: { delay: number; run: () => void; cleared: boolean }[] = [];
  const log: string[] = [];
  const lost = { count: 0 };
  const clock = { now: 0 };
  const close = connectEventStream({
    presence,
    onLost: () => {
      lost.count += 1;
    },
    create: () => {
      const source: FakeSource = {
        readyState: CONNECTING,
        closed: false,
        listeners: new Map(),
        addEventListener: (type, listener) => {
          source.listeners.set(type, listener);
        },
        onopen: null,
        onmessage: null,
        onerror: null,
        close: () => {
          source.closed = true;
          source.readyState = CLOSED;
        },
      };
      sources.push(source);
      return source;
    },
    onOpen: () => log.push("open"),
    onMessage: (data) => log.push(`message ${data}`),
    listeners: {
      "calendar.changed": () => log.push("calendar"),
      "contacts.changed": () => log.push("contacts"),
    },
    clock: {
      now: () => clock.now,
      random: () => 1,
      setTimer: (run, delay) => {
        const timer = { delay, run, cleared: false };
        timers.push(timer);
        return timer;
      },
      clearTimer: (timer) => {
        (timer as { cleared: boolean }).cleared = true;
      },
    },
  });
  const latest = () => sources.at(-1) as FakeSource;
  const open = () => {
    latest().readyState = OPEN;
    latest().onopen?.(new Event("open"));
  };
  const fail = (readyState: number) => {
    latest().readyState = readyState;
    latest().onerror?.(new Event("error"));
  };
  const emit = (type: string) =>
    latest().listeners.get(type)?.(new MessageEvent(type, { data: "{}" }));
  const fire = () => (timers.at(-1) as { run: () => void }).run();
  return {
    clock,
    close,
    emit,
    fail,
    fire,
    log,
    lost,
    open,
    sources,
    timers,
    latest,
  };
};

describe("connectEventStream", () => {
  test("routes calendar.changed hints apart from mail hints, across reconnects", () => {
    const { emit, fail, fire, log, open } = harness();
    open();
    emit("calendar.changed");
    fail(CLOSED);
    fire();
    emit("calendar.changed");
    expect(log).toEqual(["open", "calendar", "calendar"]);
  });

  test("routes contacts.changed hints to their own handler, across reconnects", () => {
    const { emit, fail, fire, log, open } = harness();
    open();
    emit("contacts.changed");
    fail(CLOSED);
    fire();
    emit("contacts.changed");
    expect(log).toEqual(["open", "contacts", "contacts"]);
  });

  test("reopens a dropped stream with backoff that an open alone doesn't reset", () => {
    const { fail, fire, log, open, sources, timers, latest } = harness();
    open();
    latest().onmessage?.(new MessageEvent("message", { data: "hint" }));
    fail(CLOSED);
    fire();
    fail(CLOSED);
    fire();
    open();
    fail(CLOSED);

    expect(sources.map((source) => source.readyState)).toEqual([
      CLOSED,
      CLOSED,
      CLOSED,
    ]);
    expect(timers.map((timer) => timer.delay)).toEqual([1000, 2000, 4000]);
    expect(log).toEqual(["open", "message hint", "open"]);
  });

  test("a server that accepts and drops the stream never reconnects faster than the backoff", () => {
    const { fail, fire, open, sources, timers } = harness();
    for (let cycle = 0; cycle < 6; cycle += 1) {
      open();
      fail(CONNECTING);
      fire();
    }
    expect(sources.slice(0, -1).every((source) => source.closed)).toBe(true);
    expect(timers.map((timer) => timer.delay)).toEqual([
      1000, 2000, 4000, 8000, 16_000, 30_000,
    ]);
  });

  test("a connection that stayed up resets the backoff", () => {
    const { clock, fail, fire, open, timers } = harness();
    fail(CLOSED);
    fire();
    fail(CLOSED);
    fire();
    open();
    clock.now += 30_000;
    fail(CLOSED);
    expect(timers.map((timer) => timer.delay)).toEqual([1000, 2000, 1000]);
  });

  test("closing stops the stream and any pending reconnect", () => {
    const { close, fail, sources, timers } = harness();
    fail(CLOSED);
    close();

    expect(timers.map((timer) => timer.cleared)).toEqual([true]);
    expect(sources.map((source) => source.closed)).toEqual([true]);
  });

  test("closes while the user is away and reopens when they return", () => {
    let here = true;
    let changed: () => void = () => undefined;
    const presence = {
      present: () => here,
      subscribe: (listener: () => void) => {
        changed = listener;
        return () => undefined;
      },
    };
    const { fail, fire, log, open, sources, timers, latest } =
      harness(presence);
    open();
    here = false;
    changed();
    expect(latest().closed).toBe(true);

    here = true;
    changed();
    open();
    fail(CLOSED);
    here = false;
    changed();
    expect(timers.at(-1)?.cleared).toBe(true);
    fire();
    expect(sources).toHaveLength(2);

    here = true;
    changed();
    expect(sources).toHaveLength(3);
    expect(log).toEqual(["open", "open"]);
  });

  test("reports every lost connection, whether the browser retries it or it is closed", () => {
    const { close, fail, fire, lost, open } = harness();
    open();
    fail(CONNECTING);
    fire();
    open();
    close();
    expect(lost.count).toBe(2);
  });

  test("ignores messages and open events from a replaced stream", () => {
    const { fail, fire, log, latest, open } = harness();
    const old = latest();
    fail(CLOSED);
    fire();

    old.onopen?.(new Event("open"));
    old.onmessage?.(new MessageEvent("message", { data: "stale" }));
    old.listeners.get("calendar.changed")?.(
      new MessageEvent("calendar.changed")
    );
    open();
    latest().onmessage?.(new MessageEvent("message", { data: "current" }));

    expect(log).toEqual(["open", "message current"]);
  });

  test("a closed stream never reconnects, even if an error arrives late", () => {
    const { close, fail, sources, timers } = harness();
    close();
    fail(CLOSED);

    expect(timers).toHaveLength(0);
    expect(sources).toHaveLength(1);
  });
});
