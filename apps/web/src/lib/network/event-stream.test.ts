import { describe, expect, test } from "bun:test";
import {
  connectEventStream,
  type EventStreamSource,
  reconnectDelay,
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
    random: () => 1,
    setTimer: (run, delay) => {
      const timer = { delay, run, cleared: false };
      timers.push(timer);
      return timer;
    },
    clearTimer: (timer) => {
      (timer as { cleared: boolean }).cleared = true;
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
  return { close, emit, fail, fire, log, lost, open, sources, timers, latest };
};

describe("reconnectDelay", () => {
  test("doubles from one second with jitter and caps at thirty", () => {
    expect(
      [0, 1, 2, 5, 10].map((attempt) => reconnectDelay(attempt, 1))
    ).toEqual([1000, 2000, 4000, 30_000, 30_000]);
    expect(reconnectDelay(3, 0)).toBe(4000);
  });
});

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

  test("reopens a stream the browser gave up on, backing off until it opens", () => {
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
    expect(timers.map((timer) => timer.delay)).toEqual([1000, 2000, 1000]);
    expect(log).toEqual(["open", "message hint", "open"]);
  });

  test("leaves a stream the browser is already retrying alone", () => {
    const { fail, sources, timers } = harness();
    fail(CONNECTING);
    const afterRetrying = timers.length;
    fail(CLOSED);

    expect(afterRetrying).toBe(0);
    expect(timers.map((timer) => timer.delay)).toEqual([1000]);
    expect(sources).toHaveLength(1);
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
    const { close, fail, lost, open } = harness();
    open();
    fail(CONNECTING);
    open();
    close();
    expect(lost.count).toBe(2);
  });

  test("a closed stream never reconnects, even if an error arrives late", () => {
    const { close, fail, sources, timers } = harness();
    close();
    fail(CLOSED);

    expect(timers).toHaveLength(0);
    expect(sources).toHaveLength(1);
  });
});
