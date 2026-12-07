import { scriptedJudge } from "../../support/test-judge";

interface Card {
  readonly title: string;
}

interface JudgeState {
  readonly candidates: Readonly<Record<string, Card>>;
  readonly source: Card;
}

const gold: { groups: readonly (readonly string[])[] } = { groups: [] };

export const judged: JudgeState[] = [];

export const labelWith = (groups: readonly (readonly string[])[]) => {
  gold.groups = groups;
  judged.length = 0;
};

const together = (a: string, b: string) =>
  gold.groups.some((group) => group.includes(a) && group.includes(b));

const several = (title: string) =>
  gold.groups.filter((group) => group.includes(title)).length > 1;

const SEVERAL = /^(.+)_several$/u;

export const oracleJudge = scriptedJudge((state, questions) => {
  const { source, candidates } = state as JudgeState;
  judged.push(state as JudgeState);
  const titleOf = (name: string) =>
    name === "source" ? source.title : (candidates[name]?.title ?? "");
  return Object.fromEntries(
    questions.map(({ name }) => {
      const asked = SEVERAL.exec(name)?.[1];
      if (asked !== undefined) {
        return [name, several(titleOf(asked)) ? 0.9 : 0.05];
      }
      return [name, together(source.title, titleOf(name)) ? 0.93 : 0.04];
    })
  );
});
