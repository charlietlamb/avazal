import { expect, test } from "bun:test";
import type { Card } from "@avazal/schema/chat/messages/message";
import {
  cardFields,
  cardFooter,
  cardTitle,
} from "@/chat/app-content/legacy-card-view";

const CARD: typeof Card.Type = {
  _tag: "Card",
  title: "#508 Audit log API",
  titleUrl: "https://github.com/brindle/billing-api/pull/508",
  pretext: null,
  text: null,
  authorName: "tom-becker",
  authorIconUrl: null,
  fields: [
    { title: "Repository", value: "brindle/billing-api", short: true },
    { title: "Reviewers", value: "Daniel Ortiz", short: true },
    {
      title: "Notes",
      value:
        "Backfills the hash chain for every event created before the audit log shipped.",
      short: false,
    },
  ],
  imageUrl: null,
  footer: "GitHub",
  color: "#2EB67D",
};

test("a leading pull request or issue ref splits from the title", () => {
  expect(cardTitle("#508 Audit log API")).toEqual({
    ref: "#508",
    name: "Audit log API",
  });
  expect(cardTitle("ENG-12 Fix login")).toEqual({
    ref: "ENG-12",
    name: "Fix login",
  });
  expect(cardTitle("Disk usage above 80%")).toEqual({
    ref: null,
    name: "Disk usage above 80%",
  });
});

test("short fields join the meta row and long ones stay full width", () => {
  const { meta, wide } = cardFields(CARD);
  expect(meta.map((field) => field.label)).toEqual(["Repository", "Reviewers"]);
  expect(wide.map((field) => field.label)).toEqual(["Notes"]);
});

test("the footer drops when it repeats the sending app", () => {
  expect(cardFooter(CARD, "GitHub", null)).toBe("");
  expect(cardFooter(CARD, "Datadog", "Today at 3:02 PM")).toBe(
    "GitHub · Today at 3:02 PM"
  );
});
