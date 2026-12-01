import { expect, test } from "bun:test";
import { readerIntro } from "../src/mail/reader/reader-intro";

test("summarises the selected tab when nothing is open", () => {
  const counts = { needs_reply: 4, updates: 1, other: 0 };
  const intro = readerIntro("needs_reply", counts);
  expect({
    title: intro.title,
    subtitle: intro.subtitle,
    hints: intro.hints.map((hint) => hint.label),
  }).toEqual({
    title: "4 need a reply",
    subtitle: "1 update needs no reply",
    hints: ["Open first", "Move down / up", "Compose", "Command menu"],
  });
  expect(readerIntro("other", counts).title).toBe("Nothing else here");
  expect(readerIntro("needs_reply", { ...counts, needs_reply: 0 }).title).toBe(
    "You're all caught up"
  );
});
