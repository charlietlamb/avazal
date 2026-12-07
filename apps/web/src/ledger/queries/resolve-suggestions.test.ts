import { expect, test } from "bun:test";
import {
  resolveSuggestions,
  type SuggestionPlace,
} from "@/ledger/queries/resolve-suggestions";

const PR = "github:acme/app/pull/1";
const MESSAGE = "evt_message";
const OWN_EVENT = "evt_own";

const chain: SuggestionPlace = {
  id: "wrk_other",
  key: "app#2",
  kind: "github",
  link: { to: "/chains/$chainId", params: { chainId: "wrk_other" } },
  title: "Other chain",
};

const message: SuggestionPlace = {
  id: MESSAGE,
  key: "#eng",
  kind: "slack",
  link: { to: "/events/$eventId", params: { eventId: MESSAGE } },
  title: "Is this the fix for checkout?",
};

const places: Readonly<Record<string, SuggestionPlace>> = {
  [MESSAGE]: message,
  "github:acme/app/pull/2": chain,
};

const placeOf = (ref: string) => Promise.resolve(places[ref]);

test("a suggestion from a message outside any chain names the message", async () => {
  const suggestions = await resolveSuggestions(
    [
      { from: MESSAGE, to: PR, rel: "discusses", confidence: 0.6 },
      { from: MESSAGE, to: PR, rel: "touches", confidence: 0.5 },
    ],
    new Set([PR]),
    placeOf
  );
  expect(suggestions).toEqual([
    {
      ...message,
      confidence: 0.5,
      decide: { from: MESSAGE, to: PR, rel: "touches" },
    },
  ]);
});

test("a suggestion from one of the chain's own events points at the far end", async () => {
  const suggestions = await resolveSuggestions(
    [{ from: OWN_EVENT, to: "github:acme/app/pull/2", rel: "discusses" }],
    new Set([PR, OWN_EVENT]),
    placeOf
  );
  expect(suggestions.map((suggestion) => suggestion.id)).toEqual([chain.id]);
});

test("a far end that can't be found is left out", async () => {
  const suggestions = await resolveSuggestions(
    [{ from: "evt_gone", to: PR, rel: "discusses" }],
    new Set([PR]),
    placeOf
  );
  expect(suggestions).toEqual([]);
});
