import { describe, expect, test } from "bun:test";
import { UserId } from "@avazal/schema/principal";
import { email, paddedEmail } from "@avazal/testing/property/identity";
import { assertProperty } from "@avazal/testing/property/runs";
import { FastCheck, Schema } from "effect";
import { normalizeEmail } from "../../src/billing/access-email";
import { isCreditable } from "../../src/billing/referral";

const userId = FastCheck.stringMatching(/^user_[A-Za-z0-9]{1,12}$/).map(
  Schema.decodeSync(UserId)
);

const recased = (address: string) =>
  FastCheck.tuple(
    FastCheck.boolean(),
    FastCheck.constantFrom("", " ", "\t")
  ).map(
    ([upper, padding]) =>
      `${padding}${upper ? address.toUpperCase() : address}${padding}`
  );

const cases = FastCheck.tuple(
  FastCheck.record({ userId, email }),
  paddedEmail
).chain(([self, requestEmail]) => {
  const theirs = [self.email, requestEmail].map(normalizeEmail);
  return FastCheck.oneof(
    FastCheck.tuple(FastCheck.constant(self.userId), email).map(
      ([id, address]) => ({ id, address, credited: false })
    ),
    FastCheck.tuple(userId, recased(self.email)).map(([id, address]) => ({
      id,
      address,
      credited: false,
    })),
    FastCheck.tuple(userId, recased(requestEmail.trim())).map(
      ([id, address]) => ({ id, address, credited: false })
    ),
    FastCheck.tuple(userId, email).map(([id, address]) => ({
      id,
      address,
      credited: id !== self.userId && !theirs.includes(normalizeEmail(address)),
    }))
  ).map(({ id, address, credited }) => ({
    self,
    requestEmail,
    referrer: { id, email: address },
    credited,
  }));
});

describe("isCreditable", () => {
  test("RA-04 a requester never credits themselves, by id or by email", () => {
    assertProperty(
      FastCheck.property(
        cases,
        ({ self, requestEmail, referrer, credited }) => {
          expect(isCreditable(self, requestEmail, referrer)).toBe(credited);
        }
      )
    );
  });

  test("RA-04 a different person is credited, and the email the requester asks with counts as theirs", () => {
    const self = {
      userId: Schema.decodeSync(UserId)("user_self"),
      email: "self@acme.test",
    };
    const referrer = { id: "user_other", email: "other@acme.test" };
    expect(isCreditable(self, "self@acme.test", referrer)).toBe(true);
    expect(isCreditable(self, " OTHER@acme.test", referrer)).toBe(false);
  });
});
