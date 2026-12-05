import { describe, expect, test } from "bun:test";
import { personOf } from "@avazal/ledger/schema/person-of";
import { memberIdOfPerson } from "@/lib/ledger-account/member-id-of-person";

const members = [
  { id: "mem_1", userId: "user-one" },
  { id: "mem_2", userId: "user-two" },
];

describe("memberIdOfPerson", () => {
  test("maps a person id back to the organization member id", () => {
    expect(memberIdOfPerson(members, personOf("user-two"))).toBe("mem_2");
  });

  test("rejects a person who is not in the organization", () => {
    expect(() => memberIdOfPerson(members, personOf("user-three"))).toThrow(
      "not a member"
    );
  });
});
