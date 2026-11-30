import { describe, expect, test } from "bun:test";
import { makeConnectivity, SUSTAINED_MS } from "@/lib/network/connectivity";

const harness = () => {
  const clock = { now: 0 };
  const device = { online: true };
  const timers: { cancelled: boolean; ms: number; run: () => void }[] = [];
  const probes: ((up: boolean | Response) => void)[] = [];
  const statuses: string[] = [];
  const connectivity = makeConnectivity({
    isOnline: () => device.online,
    now: () => clock.now,
    probe: () =>
      new Promise((answer) =>
        probes.push((up) =>
          answer(
            up instanceof Response
              ? up
              : new Response(null, { status: up ? 200 : 503 })
          )
        )
      ),
    random: () => 1,
    schedule: (run, ms) => {
      const timer = { cancelled: false, ms, run };
      timers.push(timer);
      return () => {
        timer.cancelled = true;
      };
    },
  });
  connectivity.subscribe(() => statuses.push(connectivity.status()));
  const settle = () => new Promise((done) => setTimeout(done, 0));
  const probeAfterWait = async (up: boolean | Response) => {
    const timer = timers.at(-1);
    clock.now += timer?.ms ?? 0;
    timer?.run();
    probes.at(-1)?.(up);
    await settle();
  };
  return {
    clock,
    connectivity,
    device,
    probeAfterWait,
    probes,
    settle,
    statuses,
    timers,
  };
};

describe("makeConnectivity", () => {
  test("a single failed request recovers without ever reporting an outage", async () => {
    const { connectivity, probeAfterWait, statuses } = harness();
    connectivity.failed();
    await probeAfterWait(true);
    expect(statuses).toEqual(["failing", "online"]);
  });

  test("a burst of failures runs one probe, backing off with a cap", async () => {
    const { connectivity, probeAfterWait, probes, timers } = harness();
    for (let failure = 0; failure < 20; failure += 1) {
      connectivity.failed();
    }
    expect(timers).toHaveLength(1);
    for (let round = 0; round < 7; round += 1) {
      await probeAfterWait(false);
    }
    expect(probes).toHaveLength(7);
    expect(timers.map((timer) => timer.ms)).toEqual([
      1000, 2000, 4000, 8000, 16_000, 30_000, 30_000, 30_000,
    ]);
  });

  test("reports unreachable only once the outage has lasted", async () => {
    const { connectivity, probeAfterWait, statuses } = harness();
    connectivity.failed();
    await probeAfterWait(false);
    await probeAfterWait(false);
    expect(connectivity.status()).toBe("failing");
    await probeAfterWait(false);
    await probeAfterWait(false);
    expect(statuses).toEqual(["failing", "unreachable"]);
    await probeAfterWait(true);
    expect(statuses).toEqual(["failing", "unreachable", "online"]);
  });

  test("tells a device that went offline apart from Avazal being down", async () => {
    const { clock, connectivity, device, probeAfterWait } = harness();
    device.online = false;
    connectivity.failed();
    clock.now += SUSTAINED_MS;
    await probeAfterWait(false);
    expect(connectivity.status()).toBe("offline");
  });

  test("a response that lands after the device went offline doesn't end the outage", async () => {
    const { clock, connectivity, device, probeAfterWait } = harness();
    device.online = false;
    connectivity.failed();
    connectivity.reached();
    expect(connectivity.status()).toBe("failing");
    clock.now += SUSTAINED_MS;
    await probeAfterWait(false);
    expect(connectivity.status()).toBe("offline");
    device.online = true;
    connectivity.reached();
    expect(connectivity.status()).toBe("online");
  });

  test("reads wait for the probe while failing and fail fast once unreachable", async () => {
    const { clock, connectivity, probeAfterWait } = harness();
    connectivity.failed();
    let waited = "pending";
    connectivity.ready().then(() => {
      waited = "resolved";
    });
    await probeAfterWait(true);
    expect(waited).toBe("resolved");

    connectivity.failed();
    const parked = connectivity.ready().catch((error: unknown) => error);
    clock.now += SUSTAINED_MS;
    await probeAfterWait(false);
    expect(await parked).toBeInstanceOf(TypeError);
    expect(await connectivity.ready().catch((error) => error)).toBeInstanceOf(
      TypeError
    );
  });

  test("an aborted read stops waiting with its own reason", async () => {
    const { connectivity } = harness();
    connectivity.failed();
    const navigation = new AbortController();
    const waiting = connectivity
      .ready(navigation.signal)
      .catch((error: unknown) => error);
    navigation.abort(new DOMException("left", "AbortError"));
    expect(((await waiting) as DOMException).name).toBe("AbortError");
  });

  test("waking from sleep starts a fresh window instead of reporting an outage", async () => {
    const { clock, connectivity, timers, probes, settle } = harness();
    connectivity.failed();
    clock.now += 3_600_000;
    timers.at(-1)?.run();
    probes.at(-1)?.(false);
    await settle();
    expect(connectivity.status()).toBe("failing");
  });

  test("a recheck probes straight away and a success elsewhere recovers", () => {
    const { connectivity, probes, timers } = harness();
    connectivity.failed();
    connectivity.recheck();
    expect(timers[0]?.cancelled).toBe(true);
    expect(probes).toHaveLength(1);
    connectivity.reached();
    expect(connectivity.status()).toBe("online");
  });

  test("a flapping server keeps the backoff instead of starting over", async () => {
    const { connectivity, probeAfterWait, timers } = harness();
    connectivity.failed();
    await probeAfterWait(true);
    connectivity.failed();
    await probeAfterWait(true);
    connectivity.failed();
    expect(timers.map((timer) => timer.ms)).toEqual([1000, 2000, 4000]);
  });

  test("a server that stays up for a while starts the backoff over", async () => {
    const { clock, connectivity, probeAfterWait, timers } = harness();
    connectivity.failed();
    await probeAfterWait(false);
    await probeAfterWait(true);
    clock.now += 30_000;
    connectivity.failed();
    expect(timers.map((timer) => timer.ms)).toEqual([1000, 2000, 1000]);
  });

  test("a shed probe waits out Retry-After without reporting an outage early", async () => {
    const { connectivity, probeAfterWait, timers } = harness();
    connectivity.failed();
    await probeAfterWait(
      new Response(null, { status: 503, headers: { "retry-after": "5" } })
    );
    expect(timers.at(-1)?.ms).toBe(5000);
    expect(connectivity.status()).toBe("failing");
    await probeAfterWait(
      new Response(null, { status: 429, headers: { "retry-after": "10" } })
    );
    expect(timers.at(-1)?.ms).toBe(10_000);
    expect(connectivity.status()).toBe("failing");
    await probeAfterWait(false);
    expect(connectivity.status()).toBe("unreachable");
  });
});
