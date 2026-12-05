import { expect, test } from "bun:test";
import { eligible } from "../../src/domain/eligibility";

const owner = ["olive@acme.test", "olive.alias@acme.test"];
const decide = (
  address: string,
  history: { wroteTo?: boolean; met?: boolean; bulk?: boolean } = {}
) =>
  eligible({
    address,
    ownerAddresses: owner,
    wroteTo: history.wroteTo ?? false,
    met: history.met ?? false,
    bulk: history.bulk ?? false,
  });

test("someone the user wrote to is a contact", () => {
  expect(decide("maya@fund.example", { wroteTo: true })).toBe(true);
});

test("a sender the user never answered is not a contact", () => {
  expect(decide("maya@fund.example")).toBe(false);
});

test("automated senders and the user's own aliases are never contacts", () => {
  expect({
    noreply: decide("noreply@shop.example", { wroteTo: true }),
    doNotReply: decide("do-not-reply@bank.example", { wroteTo: true }),
    list: decide("news@digest.example", { wroteTo: true, bulk: true }),
    alias: decide("Olive.Alias@acme.test", { wroteTo: true }),
  }).toEqual({ noreply: false, doNotReply: false, list: false, alias: false });
});

test("a same-domain coworker is a contact", () => {
  expect(decide("sam@acme.test", { wroteTo: true })).toBe(true);
});

test("someone the user met is a contact without any email", () => {
  expect(decide("ben@partner.example", { met: true })).toBe(true);
});
