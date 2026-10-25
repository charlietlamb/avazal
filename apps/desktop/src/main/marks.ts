import { writeFileSync } from "node:fs";

const marks: Record<string, number> = {};
const file = process.env.AVAZAL_MARKS_FILE;

export const mark = (name: string) => {
  marks[name] ??= Math.round(performance.now());
  if (file) {
    writeFileSync(file, JSON.stringify(marks));
  }
};

Object.assign(globalThis, { __avazalMarks: marks });
