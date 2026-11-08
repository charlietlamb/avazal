import { expect, test } from "bun:test";
import { eligibility } from "../../src/domain/eligibility";

const owner = ["olive@acme.test", "olive.alias@acme.test"];
const decide = (
  address: string,
  history: { wroteTo?: boolean; met?: boolean; bulk?: boolean } = {}
) =>
  eligibility({
    address,
    ownerAddresses: owner,
    wroteTo: history.wroteTo ?? false,
    met: history.met ?? false,
    bulk: history.bulk ?? false,
  });

test("someone the user wrote to is an external contact", () => {
  expect(decide("maya@fund.example", { wroteTo: true })).toEqual({
    _tag: "Eligible",
    internal: false,
  });
});

test("a sender the user never answered is not a contact", () => {
  expect(decide("maya@fund.example")).toEqual({ _tag: "Ineligible" });
});

test("automated senders and the user's own aliases are never contacts", () => {
  expect({
    noreply: decide("noreply@shop.example", { wroteTo: true }),
    doNotReply: decide("do-not-reply@bank.example", { wroteTo: true }),
    list: decide("news@digest.example", { wroteTo: true, bulk: true }),
    alias: decide("Olive.Alias@acme.test", { wroteTo: true }),
  }).toEqual({
    noreply: { _tag: "Ineligible" },
    doNotReply: { _tag: "Ineligible" },
    list: { _tag: "Ineligible" },
    alias: { _tag: "Ineligible" },
  });
});

test("a same-domain coworker is eligible and internal", () => {
  expect(decide("sam@acme.test", { wroteTo: true })).toEqual({
    _tag: "Eligible",
    internal: true,
  });
});

test("sharing a free mail domain does not make someone internal", () => {
  expect(
    eligibility({
      address: "friend@gmail.com",
      ownerAddresses: ["olive@gmail.com"],
      wroteTo: true,
      met: false,
      bulk: false,
    })
  ).toEqual({ _tag: "Eligible", internal: false });
});

test("someone the user met is eligible without any email", () => {
  expect(decide("ben@partner.example", { met: true })).toEqual({
    _tag: "Eligible",
    internal: false,
  });
});

test.each([
  ["friend@gmx.de", "olive@gmx.de"],
  ["friend@yahoo.co.uk", "olive@yahoo.co.uk"],
  ["friend@outlook.de", "olive@outlook.de"],
])("sharing the free mail domain of %s does not make someone internal", (address, ownerAddress) => {
  expect(
    eligibility({
      address,
      ownerAddresses: [ownerAddress],
      wroteTo: true,
      met: false,
      bulk: false,
    })
  ).toEqual({ _tag: "Eligible", internal: false });
});

test("addresses without a usable domain are never internal", () => {
  expect(
    eligibility({
      address: "friend@localhost",
      ownerAddresses: ["olive@localhost"],
      wroteTo: true,
      met: false,
      bulk: false,
    })
  ).toEqual({ _tag: "Eligible", internal: false });
});
