import { describe, expect, test } from "bun:test";
import { Option } from "effect";
import { askIdOf } from "../../src/asks/ask-id";
import {
  CUSTOMER_UPDATE_QUESTIONS,
  type OpenAsk,
} from "../../src/asks/ask-plan";
import {
  ADA,
  addressees,
  DAN,
  event,
  GRACE,
  MAYA,
  mention,
  ORG,
  plan,
  ROOT,
  review,
} from "./plan-support";

describe("ask plan in a thread", () => {
  test("with the judge off a mention still asks and a thread reply does not", () => {
    const reply = event({ id: "evt_2", subject: "slack:C1/2.000" });
    expect(plan(reply, { root: ROOT, rootAuthor: DAN })).toMatchObject({
      writes: [],
      judge: false,
    });
    expect(addressees(plan(mention("UDAN")))).toEqual([DAN]);
  });

  test("with the judge on filter and required cues wait for the judge", () => {
    expect(plan(mention("UDAN"), { judge: true })).toMatchObject({
      writes: [],
      judge: true,
    });
    expect(plan(review(ADA, GRACE), { judge: true }).judge).toBe(false);
  });

  test("a second ask in the thread bumps the open ask and closes its range", () => {
    const first = plan(review(ADA, GRACE)).writes[0];
    if (first === undefined) {
      throw new Error("expected an ask");
    }
    const open: OpenAsk = { ...first, seq: 7 };
    const later = {
      ...review(ADA, GRACE),
      id: "evt_9",
      occurredAt: new Date("2026-12-06T11:00:00Z"),
    };
    expect(plan(later, { open: [open] }).writes[0]).toMatchObject({
      id: first.id,
      firstEventId: "evt_1",
      lastEventId: "evt_9",
      closes: Option.some(7),
    });
    expect(plan(review(ADA, GRACE), { open: [open] }).writes).toEqual([]);
  });

  test("ordinary replies are judged only after the latest ask", () => {
    const open: OpenAsk = {
      id: askIdOf(ORG, ROOT, DAN),
      root: ROOT,
      addressee: DAN,
      asker: MAYA,
      kind: "reply",
      reason: "mention",
      firstAskedAt: new Date("2026-12-06T10:00:00Z"),
      firstEventId: "evt_1",
      lastEventId: "evt_1",
      lastAskedAt: new Date("2026-12-06T10:00:00Z"),
      seq: 3,
    };
    const teammate = event({
      id: "evt_5",
      subject: "slack:C1/5.000",
      actor: "slack:user:T1:UPRIYA",
    });
    const context = { root: ROOT, rootAuthor: MAYA, open: [open] };
    expect(plan(teammate, { ...context, judge: true }).judge).toBe(true);

    const refreshed = {
      ...open,
      lastAskedAt: new Date("2026-12-06T12:00:00Z"),
      lastEventId: "evt_6",
    };
    for (const actor of [teammate.actor, MAYA]) {
      expect(
        plan({ ...teammate, actor }, { ...context, open: [refreshed] }).resolve
      ).toEqual([]);
    }
  });
  test("a teammate's reply in a shared thread is judged only for an unambiguous ask", () => {
    const priya = "slack:user:T1:UPRIYA";
    const [dan, grace] = plan(mention("UDAN", "UGRACE")).writes.map(
      (write, seq) => ({ ...write, seq })
    );
    if (!(dan && grace)) {
      throw new Error("expected both asks");
    }
    const open = [dan, { ...grace, asker: priya, lastEventId: "evt_grace" }];
    const teammate = event({
      actor: "slack:user:T1:UTEAMMATE",
      sourceKind: "slack",
      subject: "slack:C1/5.000",
      occurredAt: new Date("2026-12-06T11:00:00Z"),
    });
    const context = { root: ROOT, open, judge: true };
    expect(plan(teammate, context).resolve).toEqual([]);
    expect(
      plan({ ...teammate, data: mention("UPRIYA").data }, context).resolve.map(
        ({ subjectEventId }) => subjectEventId
      )
    ).toEqual(["evt_grace"]);
    expect(
      plan({ ...teammate, data: mention("UMAYA", "UPRIYA").data }, context)
        .resolve
    ).toEqual([]);
  });

  test("a uniquely matched channel answer is not replaced by a native judge subject", () => {
    const [own, channel] = plan(mention("UDAN", "UGRACE")).writes.map(
      (write, seq) => ({ ...write, seq })
    );
    if (!(own && channel)) {
      throw new Error("expected both asks");
    }
    const reply = event({
      actor: channel.addressee,
      sourceKind: "slack",
      subject: "slack:C1/5.000",
      occurredAt: new Date("2026-12-06T11:00:00Z"),
    });
    const channelAsk = {
      ...channel,
      root: "slack:C1/2.000",
      lastEventId: "evt_channel",
    };
    expect(
      plan(reply, { root: ROOT, open: [own], judge: true, channelAsk }).resolve
    ).toEqual([
      {
        ask: channelAsk,
        questions: ["answers"],
        subjectEventId: "evt_channel",
      },
    ]);
  });

  test("a late customer update uses the original ask, not a future nudge", () => {
    const first = plan(mention("UDAN")).writes[0];
    if (first === undefined) {
      throw new Error("expected an ask");
    }
    const refreshed = {
      ...first,
      seq: 3,
      lastAskedAt: new Date("2026-12-06T12:00:00Z"),
      lastEventId: "evt_6",
    };
    const reply = event({
      actor: DAN,
      sourceKind: "slack",
      subject: "slack:C1/5.000",
    });
    const context = { root: ROOT, open: [refreshed] };
    expect(plan(reply, context).resolve).toEqual([]);
    expect(
      plan({ ...reply, occurredAt: new Date("2026-12-06T11:00:00Z") }, context)
        .resolve
    ).toEqual([
      {
        ask: refreshed,
        questions: CUSTOMER_UPDATE_QUESTIONS,
        subjectEventId: refreshed.firstEventId,
      },
    ]);
  });
});
