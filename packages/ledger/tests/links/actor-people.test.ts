import { expect, test } from "bun:test";
import { actorPeople } from "../../src/links/judge/store/actor-names";

const SLACK = "slack:user:T1:UCL";
const GITHUB = "github:user:charlietlamb";

test("a suggested Slack and GitHub join counts as shared people, but never names or applies", () => {
  const { personOf, peopleOf } = actorPeople([
    { actor: SLACK, person_id: "per_charlie", applied: true },
    { actor: GITHUB, person_id: "per_charlie", applied: false },
  ]);
  expect(personOf(GITHUB)).toBe(GITHUB);
  expect(peopleOf(GITHUB)).toEqual([GITHUB, "per_charlie"]);
  expect(peopleOf(SLACK)).toEqual(["per_charlie"]);
  expect(peopleOf("github:user:someone")).toEqual(["github:user:someone"]);
});
