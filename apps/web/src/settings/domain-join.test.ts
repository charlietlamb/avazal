import { describe, expect, test } from "bun:test";
import { MailRequestError } from "@/mail/mail-api";
import { domainJoinError, domainJoinView } from "@/settings/domain-join";

describe("domainJoinView", () => {
  test("an owner with a work email can open their domain", () => {
    expect(
      domainJoinView({
        role: "owner",
        autoJoinDomain: null,
        eligibleDomain: "acme.com",
      })
    ).toEqual({
      checked: false,
      disabled: false,
      title: "Anyone with an @acme.com email can join",
      description:
        "People who sign up with a verified @acme.com address join as members.",
    });
  });

  test("an open domain stays visible to members but locked", () => {
    expect(
      domainJoinView({
        role: "member",
        autoJoinDomain: "acme.com",
        eligibleDomain: "acme.com",
      })
    ).toEqual({
      checked: true,
      disabled: true,
      title: "Anyone with an @acme.com email can join",
      description: "Only owners and admins can change this.",
    });
  });

  test("a personal email has nothing to open", () => {
    expect(
      domainJoinView({
        role: "admin",
        autoJoinDomain: null,
        eligibleDomain: null,
      })
    ).toMatchObject({ checked: false, disabled: true });
  });
});

describe("domainJoinError", () => {
  test("names the domain another workspace already claimed", () => {
    expect(
      domainJoinError(
        new MailRequestError("/v1/org/settings/auto-join", 409, {
          _tag: "DomainTaken",
        }),
        "acme.com"
      )
    ).toBe("Another workspace already lets @acme.com join.");
    expect(domainJoinError(new Error("boom"), "acme.com")).toBe(
      "Couldn't save. Try again."
    );
  });
});
