import { rankBy } from "@avazal/schema/match";
import { typedLink } from "../../src/chat/composer/rich-text/links";
import { parseInlines } from "../../src/chat/composer/rich-text/markup-inline";

const ROUNDS = 5;
const DIRECTORY = 10_000;
const QUERY = "person99";

const labels = Array.from(
  { length: DIRECTORY },
  (_, index) => `Person${index} Tester${index % 97}`
);
const keystrokes = QUERY.split("").map((_, end) => QUERY.slice(0, end + 1));

const CASES: readonly (readonly [string, () => unknown])[] = [
  [
    `rankBy ${DIRECTORY} labels, per keystroke of "${QUERY}"`,
    () => {
      for (const query of keystrokes) {
        rankBy(labels, (label) => label, query);
      }
    },
  ],
  ['parseInlines "*a " x13,333', () => parseInlines("*a ".repeat(13_333))],
  ['parseInlines "`a " x13,333', () => parseInlines("`a ".repeat(13_333))],
  [
    'typedLink URL + "." x40,000',
    () => typedLink(`x https://a.co/${".".repeat(40_000)}x `),
  ],
];

const median = (values: readonly number[]) =>
  values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

const timed = (run: () => unknown) => {
  const start = performance.now();
  run();
  return performance.now() - start;
};

for (const [name, run] of CASES) {
  run();
  const perRound = name.startsWith("rankBy") ? keystrokes.length : 1;
  const ms = median(Array.from({ length: ROUNDS }, () => timed(run)));
  console.log(`${name.padEnd(48)} ${(ms / perRound).toFixed(1)} ms`);
}
