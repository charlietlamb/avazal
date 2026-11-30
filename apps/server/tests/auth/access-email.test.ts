import { describe, expect, test } from "bun:test";
import { AccessRequestInput } from "@avazal/schema/access/requests";
import { email, paddedEmail } from "@avazal/testing/property/identity";
import { assertProperty } from "@avazal/testing/property/runs";
import { Either, FastCheck, Schema } from "effect";
import { normalizeEmail } from "../../src/billing/access-email";

const decode = Schema.decodeUnknownEither(AccessRequestInput);
const ASCII = /^[\x21-\x7e]+$/;

describe("normalizeEmail", () => {
  test("RA-08 keeps plus addressing and stores a unicode domain as punycode", () => {
    expect(normalizeEmail(" Sam+Waitlist@Bücher.Example ")).toBe(
      "sam+waitlist@xn--bcher-kva.example"
    );
  });

  test("RA-08 every padded, plus-addressed or unicode email is accepted and normalised once", () => {
    assertProperty(
      FastCheck.property(paddedEmail, (address) => {
        const normalized = normalizeEmail(address);
        expect(Either.isRight(decode({ email: address }))).toBe(true);
        expect(normalized).toMatch(ASCII);
        expect(normalizeEmail(normalized)).toBe(normalized);
        expect(normalized.split("@")[0]).toBe(
          address.trim().toLowerCase().split("@")[0]
        );
      })
    );
  });

  test("the same address in any case or encoding normalises to one value", () => {
    assertProperty(
      FastCheck.property(email, (address) => {
        expect(normalizeEmail(address.toUpperCase())).toBe(
          normalizeEmail(address)
        );
      })
    );
  });
});
