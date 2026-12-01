import { describe, expect, test } from "bun:test";
import {
  phraseOfTime,
  TYPED_TIME,
  timeOfPhrase,
  WRITTEN_TIME,
} from "@/prompt/prompt-time";

const typed = (text: string) => [...text.matchAll(TYPED_TIME)].map(([m]) => m);
const written = (text: string) =>
  [...text.matchAll(WRITTEN_TIME)].map(([m]) => m);

describe("time phrases", () => {
  test.each([
    ["Every weekday at 5pm, DM me", "Every weekday at 5pm"],
    ["each morning post in #eng ", "each morning"],
    ["Fridays at 9:30 am. Summarise", "Fridays at 9:30 am"],
    ["on Mondays and Thursdays, message me", "on Mondays and Thursdays"],
  ])("%s wraps %s once it's finished", (text, phrase) => {
    expect(typed(text)).toEqual([phrase]);
  });

  test("a phrase still being typed is left alone", () => {
    expect(typed("every weekday at 5")).toEqual([]);
    expect(typed("every weekday at")).toEqual([]);
    expect(typed("every weekday")).toEqual([]);
  });

  test("saved words wrap at the end of the text too", () => {
    expect(written("DM me what shipped every weekday at 5 PM")).toEqual([
      "every weekday at 5 PM",
    ]);
  });

  test.each([
    ["every weekday at 5pm", { at: "17:00", days: 5 }],
    ["each morning", { at: "09:00", days: 7 }],
    ["every evening", { at: "18:00", days: 7 }],
    ["Fridays at noon", { at: "12:00", days: 1 }],
    ["every day at 12am", { at: "00:00", days: 7 }],
    ["Mondays and Fridays at 14:30", { at: "14:30", days: 2 }],
  ])("%s reads as %j", (phrase, { at, days }) => {
    const time = timeOfPhrase(phrase);
    expect(time.at).toBe(at);
    expect(time.days).toHaveLength(days);
  });

  test("a picked time writes back as words that read the same", () => {
    expect(
      phraseOfTime({ at: "17:00", days: timeOfPhrase("weekdays").days })
    ).toBe("every weekday at 5 PM");
    expect(phraseOfTime({ at: "09:30", days: ["monday", "friday"] })).toBe(
      "Mondays and Fridays at 9:30 AM"
    );
    const back = phraseOfTime(timeOfPhrase("Fridays at 9:30 am"));
    expect(timeOfPhrase(back)).toEqual(timeOfPhrase("Fridays at 9:30 am"));
  });
});
