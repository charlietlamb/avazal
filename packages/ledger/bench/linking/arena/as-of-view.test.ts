import { expect, test } from "bun:test";
import { pairedSuite } from "../paired-suite";
import { asOfView, slackRows } from "./as-of-view";

const { world, messages } = pairedSuite("dev");
const at = (iso: string) => Date.parse(iso);

test("the view holds only same-org events strictly before the focal, frozen", () => {
  for (const focal of messages) {
    const view = asOfView(world.inputs, world.set.people, focal);
    expect(Object.isFrozen(view)).toBe(true);
    expect(Object.isFrozen(view.events)).toBe(true);
    expect(view.focal.subject).toBe(focal.subject);
    for (const event of view.events) {
      expect(event.organizationId).toBe(focal.organizationId);
      expect(
        event.subject === focal.subject ||
          at(event.occurredAt) < at(focal.occurredAt)
      ).toBe(true);
    }
    expect(view.members.every(({ orgId }) => orgId === view.orgId)).toBe(true);
  }
});

test("refs to subjects the view cannot see yield no links or work items, and unseen aliases are dropped", () => {
  const [focal] = messages;
  if (!focal) {
    throw new Error("no focal message");
  }
  const absent = "github:acme/ghost/pull/99999";
  const referring = { ...focal, refs: [{ to: absent, rel: "refs" }] };
  const unseen = `github:ghost-${focal.organizationId}`;
  const people = world.set.people.map((person) =>
    person.orgId === focal.organizationId
      ? { ...person, actorKeys: [...person.actorKeys, unseen] }
      : person
  );
  const view = asOfView(
    world.inputs.map((input) => (input.id === focal.id ? referring : input)),
    people,
    referring
  );
  expect(
    view.links().some(({ from, to }) => from === absent || to === absent)
  ).toBe(false);
  expect(
    view
      .workItems()
      .some(({ anchor, subjects }) => [anchor, ...subjects].includes(absent))
  ).toBe(false);
  const actors = new Set(view.events.map(({ actor }) => actor));
  expect(
    view.members.every(({ actorKeys }) =>
      actorKeys.every((key) => actors.has(key))
    )
  ).toBe(true);
});

test("a planted future event and a foreign-org event never reach the view, its links or its work items", () => {
  const [focal] = messages;
  const sibling = world.inputs.find(
    (input) =>
      input.organizationId === focal?.organizationId &&
      input.subject.startsWith("github:")
  );
  const foreign = world.inputs.find(
    ({ organizationId }) => organizationId !== focal?.organizationId
  );
  if (!(focal && sibling && foreign)) {
    throw new Error("fixture lacks a focal, a same-org PR or a foreign event");
  }
  const future = {
    ...sibling,
    subject: `${sibling.subject}-future`,
    seq: Number.MAX_SAFE_INTEGER,
    occurredAt: new Date(at(focal.occurredAt) + 3_600_000).toISOString(),
    text: focal.text,
  };
  const backdated = {
    ...sibling,
    id: "evt_backdated",
    subject: `${sibling.subject}-backdated`,
    seq: focal.seq + 1,
    occurredAt: new Date(at(focal.occurredAt) - 3_600_000).toISOString(),
    text: focal.text,
  };
  const view = asOfView(
    [...world.inputs, future, backdated, { ...foreign, text: focal.text }],
    world.set.people,
    focal
  );
  const seen = new Set([
    ...view.events.map(({ subject }) => subject),
    ...view.links().flatMap(({ from, to }) => [from, to]),
    ...view.workItems().flatMap(({ subjects }) => subjects),
  ]);
  expect(seen.has(future.subject)).toBe(false);
  expect(seen.has(backdated.subject)).toBe(false);
  expect(seen.has(foreign.subject)).toBe(false);
  expect(
    view.links().every(({ at: linked }) => at(linked) <= at(view.at))
  ).toBe(true);
  expect(
    slackRows(view).every(({ at: posted }) => at(posted) <= at(view.at))
  ).toBe(true);
});
