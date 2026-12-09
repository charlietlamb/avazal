import { expect, test } from "bun:test";
import { factsOf, refLabel, refTarget, subjectLabel } from "./subject-label";

const THREAD = "slack:C07TEAM:1796654964.191789";

test("a Slack thread names its root author and channel", () => {
  expect(
    subjectLabel(THREAD, { author: "Ayush Rodrigues", channel: "team" })
  ).toBe("Ayush's thread in #team");
});

test("a Slack thread falls back to its channel, then to a plain label", () => {
  expect(subjectLabel(THREAD, { channel: "team" })).toBe("Thread in #team");
  expect(subjectLabel(THREAD, { author: "Ayush" })).toBe(
    "Ayush's Slack thread"
  );
  expect(subjectLabel(THREAD)).toBe("Slack thread");
});

test("Slack channels show their name, never their id", () => {
  expect(subjectLabel("slack:channel:C07TEAM", { channel: "team" })).toBe(
    "#team"
  );
  expect(subjectLabel("slack:channel:C07TEAM")).toBe("Slack channel");
});

test("GitHub subjects read as repo and number, commit or deploy", () => {
  expect(subjectLabel("github:useautumn/autumn/pull/6845")).toBe("autumn#6845");
  expect(subjectLabel("github:useautumn/autumn/issues/12")).toBe("autumn#12");
  expect(
    subjectLabel(
      "github:useautumn/autumn/commit/a3f9c21d4e8b7f60a1c2b3d4e5f60718293a4b5c"
    )
  ).toBe("autumn@a3f9c21");
  expect(subjectLabel("github:useautumn/autumn/deployments/3812")).toBe(
    "autumn deploy"
  );
  expect(subjectLabel("github:useautumn/autumn/check_suite/991")).toBe(
    "autumn checks"
  );
  expect(subjectLabel("github:useautumn/autumn/check_run/5521")).toBe(
    "autumn checks"
  );
});

test("Linear issues use their key; projects and cycles never leak ids", () => {
  expect(subjectLabel("linear:AUT-37")).toBe("AUT-37");
  expect(subjectLabel("linear-cycle:AUT/12")).toBe("AUT cycle 12");
  expect(subjectLabel("linear-cycle:9f1c2e")).toBe("Linear cycle");
  expect(subjectLabel("linear-project:9f1c2e")).toBe("Linear project");
});

test("emails show their subject line", () => {
  expect(subjectLabel("gmail:18c9f", { title: "Re: Pricing" })).toBe(
    "Re: Pricing"
  );
  expect(subjectLabel("gmail:18c9f")).toBe("Email thread");
});

test("facts come from stored names and ignore blanks", () => {
  expect(
    factsOf({ actorName: "Ayush", channelName: "team" }, "Message in #team")
  ).toEqual({ author: "Ayush", channel: "team", title: "Message in #team" });
  expect(factsOf({ channelName: "" })).toEqual({});
  expect(factsOf(undefined)).toEqual({});
});

test("a reply names its thread from the root, or its own channel without one", () => {
  const reply = {
    id: "evt_reply",
    subject: "slack:C07TEAM:1796654999.000100",
    data: { channelName: "team" },
  };
  const ref = { from: "evt_reply", to: THREAD };
  expect(refLabel(reply, ref)).toBe("Thread in #team");
  expect(
    refLabel(reply, ref, new Map([[THREAD, { author: "Ayush Rodrigues" }]]))
  ).toBe("Ayush's thread in #team");
  expect(refLabel({ ...reply, subject: "slack:C09OTHER:1.0" }, ref)).toBe(
    "Slack thread"
  );
});

test("the target is the side of the link that is not the event", () => {
  const event = { id: "evt_1", subject: THREAD };
  expect(refTarget(event, { from: "evt_1", to: "linear:AUT-37" })).toBe(
    "linear:AUT-37"
  );
  expect(refTarget(event, { from: THREAD, to: "linear:AUT-37" })).toBe(
    "linear:AUT-37"
  );
  expect(refTarget(event, { from: "linear:AUT-37", to: THREAD })).toBe(
    "linear:AUT-37"
  );
});
