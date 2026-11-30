import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { rosterPair } from "@avazal/testing/property/rosters";
import { assertAsyncProperty } from "@avazal/testing/property/runs";
import {
  Array as Arr,
  Effect,
  FastCheck as fc,
  Layer,
  Logger,
  Runtime,
} from "effect";
import { LabelArrivalsLive } from "../../src/services/assistant/label-arrivals";
import { queue, resetFakes } from "../support/effects-harness";
import { arrivalWorld, CUSTOMER, groupOf, mentionOf } from "./arrival-world";
import { owedTestLayer } from "./owed-test-layer";

const live = (...config: ReadonlyArray<readonly [string, string]>) =>
  LabelArrivalsLive.pipe(Layer.provideMerge(owedTestLayer(50, config)));

const URGENT_LIVE = ["AMBIENT_URGENT_LIVE", "true"] as const;

const captured = <A, E, R>(effect: Effect.Effect<A, E, R>) => {
  const lines: string[] = [];
  const capture = Logger.map(Logger.logfmtLogger, (line) => {
    lines.push(line);
  });
  return Effect.map(
    effect.pipe(Effect.provide(Logger.replace(Logger.defaultLogger, capture))),
    () => lines
  );
};

const deliveries = () =>
  queue.enqueued.filter(({ job }) => job._tag === "DeliverNotice").length;

it.live(live(URGENT_LIVE), 120_000)("label arrivals", (it) => {
  it.effect(
    "UR-01: an urgent direct ask mentioning A in a 500-member channel sends exactly one Notify, to A",
    () =>
      Effect.gen(function* () {
        yield* resetFakes;
        const w = yield* arrivalWorld("ur-01", 30);
        const crowd = yield* w.crowd("U0X", 470);
        yield* w.open("C0BIG", "channel", [
          ...Arr.range(0, 29).map(w.external),
          ...crowd,
        ]);
        const said = yield* w.ask("C0BIG", w.external(1), "prod is down", {
          incident: true,
          mentions: [mentionOf(w.external(2))],
        });
        yield* w.arrive(said);
        expect(yield* w.urgentTo(said)).toEqual([w.userOf(2)]);
        expect(deliveries()).toBe(1);
      })
  );

  it.effect(
    "UR-02: a 300-member group mention is capped at AMBIENT_RECIPIENTS_MAX, the cap is logged and candidates go in batches of 50",
    () =>
      Effect.gen(function* () {
        yield* resetFakes;
        const w = yield* arrivalWorld("ur-02", 301);
        const everyone = Arr.range(0, 300).map(w.external);
        yield* w.open("C0GROUP", "channel", everyone);
        yield* w.group("G0ALL", everyone.slice(1));
        yield* w.openHomeForEveryone;
        const said = yield* w.ask(
          "C0GROUP",
          w.external(0),
          "can you all look?",
          {
            mentions: [groupOf("G0ALL")],
          }
        );
        const lines = yield* captured(w.arrive(said));
        expect(new Set(w.refreshed()).size).toBe(200);
        expect(queue.calls).toEqual([50, 50, 50, 50]);
        expect(
          lines.filter((line) => line.includes("recipients capped"))
        ).toHaveLength(1);
      })
  );

  it.effect(
    "a customer bug report is owed to the team and to nobody outside the channel",
    () =>
      Effect.gen(function* () {
        yield* resetFakes;
        const w = yield* arrivalWorld("ur-bug", 3);
        yield* w.open(
          "C0ACME",
          "channel",
          [w.external(0), w.external(1), CUSTOMER],
          "external"
        );
        yield* w.openHomeForEveryone;
        const said = yield* w.ask("C0ACME", CUSTOMER, "the export is broken", {
          type: "bug",
        });
        yield* w.arrive(said);
        expect(new Set(w.refreshed())).toEqual(
          new Set([w.userOf(0), w.userOf(1)])
        );
      })
  );

  it.effect(
    "a viewer's own ask in a thread they follow is not owed to them, but is to the other follower",
    () =>
      Effect.gen(function* () {
        yield* resetFakes;
        const w = yield* arrivalWorld("ur-own", 2);
        yield* w.open("C0ENG", "channel", [w.external(0), w.external(1)]);
        yield* w.openHomeForEveryone;
        const root = yield* w.say("C0ENG", w.external(1), "release thread");
        yield* w.follow("C0ENG", w.external(0), root.external);
        yield* w.follow("C0ENG", w.external(1), root.external);
        const said = yield* w.ask(
          "C0ENG",
          w.external(0),
          "can someone check?",
          {
            thread: root.external,
          }
        );
        yield* w.arrive(said);
        expect(w.refreshed()).toEqual([w.userOf(1)]);
      })
  );

  it.effect("only members with Home opened get a refresh", () =>
    Effect.gen(function* () {
      yield* resetFakes;
      const w = yield* arrivalWorld("ur-home", 3);
      yield* w.open("C0ENG", "channel", [0, 1, 2].map(w.external));
      yield* w.openHome(1);
      const said = yield* w.ask("C0ENG", w.external(0), "please review", {
        mentions: [mentionOf(w.external(1)), mentionOf(w.external(2))],
      });
      yield* w.arrive(said);
      expect(w.refreshed()).toEqual([w.userOf(1)]);
    })
  );

  it.effect("the other participant of a DM is a recipient", () =>
    Effect.gen(function* () {
      yield* resetFakes;
      const w = yield* arrivalWorld("ur-dm", 3);
      yield* w.open("D0PAIR", "dm", [w.external(0), w.external(1)]);
      yield* w.openHomeForEveryone;
      const said = yield* w.ask("D0PAIR", w.external(0), "can you look?");
      yield* w.arrive(said);
      expect(w.refreshed()).toEqual([w.userOf(1)]);
    })
  );

  it.effect(
    "the owner of an urgent incident is notified without being mentioned, and nobody else in the channel is",
    () =>
      Effect.gen(function* () {
        yield* resetFakes;
        const w = yield* arrivalWorld("ur-owner", 3);
        yield* w.open("C0ENG", "channel", [0, 1, 2].map(w.external));
        const said = yield* w.ask("C0ENG", w.external(0), "db is on fire", {
          incident: true,
        });
        yield* w.owns(said, 2);
        yield* w.arrive(said);
        expect(yield* w.urgentTo(said)).toEqual([w.userOf(2)]);
      })
  );

  it.effect(
    "UR-08: once the sender's urgent budget is spent the next ask is downgraded and sends no urgent Notify",
    () =>
      Effect.gen(function* () {
        yield* resetFakes;
        const w = yield* arrivalWorld("ur-08", 2);
        yield* w.open("C0ENG", "channel", [0, 1].map(w.external));
        const sent = yield* Effect.forEach(Arr.range(1, 4), (round) =>
          Effect.gen(function* () {
            const said = yield* w.ask("C0ENG", w.external(0), `down ${round}`, {
              incident: true,
              mentions: [mentionOf(w.external(1))],
            });
            yield* w.arrive(said);
            return (yield* w.urgentTo(said)).length;
          })
        );
        expect(sent).toEqual([1, 1, 1, 0]);
      })
  );

  it.effect(
    "UR-03: whoever the author is, whatever groups, threads and mentions say, the author is never a recipient",
    () =>
      Effect.gen(function* () {
        const w = yield* arrivalWorld("ur-03", 6);
        yield* w.openHomeForEveryone;
        const run = Runtime.runPromise(yield* Effect.runtime());
        let round = 0;
        yield* Effect.promise(() =>
          assertAsyncProperty(
            fc.asyncProperty(
              rosterPair({ maxSize: 6 }),
              fc.nat(),
              ({ members, object, posting }, pick) =>
                run(
                  Effect.gen(function* () {
                    yield* resetFakes;
                    round += 1;
                    const where = `C0R${round}`;
                    const indexOf = (found: { readonly userId: string }) =>
                      members.findIndex(
                        ({ userId }) => userId === found.userId
                      );
                    const author = pick % members.length;
                    yield* w.open(
                      where,
                      "channel",
                      members.map((_, index) => w.external(index))
                    );
                    yield* w.group(
                      `G0R${round}`,
                      posting.map((found) => w.external(indexOf(found)))
                    );
                    const root = yield* w.say(where, w.external(0), "root");
                    yield* Effect.forEach(object, (found) =>
                      w.follow(where, w.external(indexOf(found)), root.external)
                    );
                    const said = yield* w.ask(
                      where,
                      w.external(author),
                      "look?",
                      {
                        mentions: [groupOf(`G0R${round}`)],
                        thread: root.external,
                      }
                    );
                    yield* w.arrive(said);
                    const recipients = new Set([
                      ...w.refreshed(),
                      ...(yield* w.urgentTo(said)),
                    ]);
                    expect(recipients.has(w.userOf(author))).toBe(false);
                  })
                )
            )
          )
        );
      })
  );
});

it.live(live(), 60_000)("label arrivals with the urgent gate off", (it) => {
  it.effect(
    "UR-07: no urgent Notify when AMBIENT_URGENT_LIVE is off, and the ask is still owed",
    () =>
      Effect.gen(function* () {
        yield* resetFakes;
        const w = yield* arrivalWorld("ur-07", 2);
        yield* w.open("C0ENG", "channel", [0, 1].map(w.external));
        yield* w.openHomeForEveryone;
        const said = yield* w.ask("C0ENG", w.external(0), "prod is down", {
          incident: true,
          mentions: [mentionOf(w.external(1))],
        });
        yield* w.arrive(said);
        expect(yield* w.urgentTo(said)).toEqual([]);
        expect(w.refreshed()).toEqual([w.userOf(1)]);
      })
  );
});
