import { describe, expect, test } from "bun:test";
import {
  emailDomain,
  isFreeEmailDomain,
  joinableDomain,
} from "../src/email-domain";

describe("emailDomain", () => {
  test("lowercases and trims the part after the last @", () => {
    expect(emailDomain("  Ana@Acme.COM ")).toBe("acme.com");
    expect(emailDomain('"a@b"@corp.example')).toBe("corp.example");
  });

  test("rejects strings without a usable domain", () => {
    expect(emailDomain("ana")).toBeNull();
    expect(emailDomain("ana@")).toBeNull();
    expect(emailDomain("ana@localhost")).toBeNull();
    expect(emailDomain("ana@.com")).toBeNull();
  });
});

describe("isFreeEmailDomain", () => {
  test.each([
    "gmail.com",
    "googlemail.com",
    "outlook.com",
    "hotmail.co.uk",
    "live.com",
    "yahoo.com",
    "yahoo.co.jp",
    "icloud.com",
    "me.com",
    "aol.com",
    "proton.me",
    "protonmail.com",
    "gmx.de",
    "gmx.net",
    "yandex.ru",
    "zohomail.com",
    "fastmail.com",
    "hey.com",
  ])("%s is a free provider", (domain) => {
    expect(isFreeEmailDomain(domain)).toBe(true);
  });

  test.each([
    "acme.com",
    "northwind.vc",
    "gmail.acme.com",
    "outlook.acme.co",
  ])("%s is a work domain", (domain) => {
    expect(isFreeEmailDomain(domain)).toBe(false);
  });
});

describe("joinableDomain", () => {
  test("returns the work domain of a work email", () => {
    expect(joinableDomain("maya@Northwind.vc")).toBe("northwind.vc");
  });

  test("returns null for free providers and malformed emails", () => {
    expect(joinableDomain("maya@gmail.com")).toBeNull();
    expect(joinableDomain("maya@ICLOUD.com")).toBeNull();
    expect(joinableDomain("maya")).toBeNull();
  });
});
