import { describe, expect, test } from "bun:test";
import { addressees, DAN, event, MAYA, plan, ROOT } from "./plan-support";

const AGENT = "slack:bot:T1:BAUTUMN";
const AYUSH = "slack:user:T1:UAYUSH";
const asked = () => true;

const reply = (fields: { actor?: string; mentions?: string[] } = {}) =>
  event({
    id: "evt_7",
    subject: "slack:C1/7.000",
    actor: fields.actor ?? AYUSH,
    data: { teamId: "T1", mentions: fields.mentions ?? [] },
  });

const inThread = (lastSpeaker: string) => ({
  root: ROOT,
  rootAuthor: MAYA,
  lastSpeaker,
  verdict: asked,
});

describe("ask plan in a thread with an agent", () => {
  test("a reply to the agent in someone's thread asks nobody and needs no judge", () => {
    expect(addressees(plan(reply(), inThread(AGENT)))).toEqual([]);
    expect(
      plan(reply(), { ...inThread(AGENT), verdict: undefined, judge: true })
    ).toMatchObject({ writes: [], judge: false });
  });

  test("a reply that mentions the agent is addressed to it, not the root author", () => {
    expect(
      addressees(plan(reply({ mentions: ["UAUTUMN"] }), inThread(MAYA)))
    ).toEqual(["slack:user:T1:UAUTUMN"]);
  });

  test("a mention of a person in the agent's thread still asks them", () => {
    expect(
      addressees(plan(reply({ mentions: ["UMAYA"] }), inThread(AGENT)))
    ).toEqual([MAYA]);
  });

  test("the agent naming or mentioning a person asks nobody", () => {
    const fromAgent = reply({ actor: AGENT, mentions: ["UMAYA"] });
    expect(plan(fromAgent, inThread(AYUSH))).toMatchObject({
      writes: [],
      judge: false,
    });
  });

  test("a reply after a person still asks the root author", () => {
    expect(addressees(plan(reply(), inThread(DAN)))).toEqual([MAYA]);
    expect(
      addressees(plan(reply(), { ...inThread(DAN), lastSpeaker: undefined }))
    ).toEqual([MAYA]);
  });
});
