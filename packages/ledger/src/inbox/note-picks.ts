import { notePick } from "@avazal/asks/ask-questions";
import { Option, Record } from "effect";
import { NOTE_KINDS, type NotePicks } from "./sensitivity";

export const NOTE_QUESTIONS = Record.map(NOTE_KINDS, notePick);

type Choice = "skip" | "flag" | "neutral";

export const picksOf = (
  answers: Readonly<Record<string, { readonly choice: Choice }>>
): NotePicks =>
  Record.filterMap(answers, ({ choice }) =>
    choice === "neutral" ? Option.none() : Option.some(choice)
  );
