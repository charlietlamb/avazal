import { expect, test } from "bun:test";
import {
  memberActor,
  memberPersonOf,
  personOf,
} from "../../src/schema/person-of";

test("a member's own actions resolve to their person", () => {
  expect(memberPersonOf(memberActor("usr_admin"))).toBe(personOf("usr_admin"));
});

test("other actors are left to identity links", () => {
  expect(memberPersonOf("slack:user:T1:U1")).toBeUndefined();
  expect(memberPersonOf(undefined)).toBeUndefined();
});
