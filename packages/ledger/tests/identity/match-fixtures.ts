export interface FixtureActor {
  readonly actor: string;
  readonly emails?: readonly string[];
  readonly name: string;
  readonly outside?: boolean;
  readonly photo?: string;
  readonly profileNames?: readonly string[];
}

export const FIXTURE: readonly FixtureActor[] = [
  {
    actor: "slack:user:T1:UAY",
    name: "Ayush",
    photo: "f0f0f0f00f0f0f0f",
    emails: ["ayush@useautumn.com"],
  },
  {
    actor: "github:user:ay-rod",
    name: "ay-rod",
    photo: "f0f0f0f00f0f0f0e",
    profileNames: ["Ayush Rodrigues"],
  },
  {
    actor: "linear:user:L-AY",
    name: "Ayush Rodrigues",
    emails: ["ayush@useautumn.com"],
  },
  { actor: "slack:user:T1:UJY", name: "John", photo: "ffff0000ffff0000" },
  {
    actor: "github:user:johnyeocx",
    name: "johnyeocx",
    photo: "ffff0000ffff0000",
    profileNames: ["John Yeo"],
  },
  { actor: "slack:user:T1:UOW", name: "Owen", photo: "0123456789abcdef" },
  {
    actor: "github:user:og2701",
    name: "og2701",
    photo: "0123456789abcdee",
    profileNames: ["Owen Gray"],
  },
  {
    actor: "slack:user:T1:UTA",
    name: "Tanvir Ahmed",
    photo: "00ff00ff00ff00ff",
  },
  {
    actor: "github:user:SirTenzin",
    name: "SirTenzin",
    photo: "00ff00ff00ff0000",
  },
  {
    actor: "slack:user:T1:UJS",
    name: "John Smith",
    photo: "aaaa5555aaaa5555",
    outside: true,
  },
  {
    actor: "github:user:johnd",
    name: "johnd",
    photo: "5555aaaa5555aaaa",
    profileNames: ["John Doe"],
    outside: true,
  },
  { actor: "slack:user:T1:USA", name: "Sam" },
  { actor: "github:user:sam", name: "sam", profileNames: ["Sam"] },
];

const SAME_PERSON: readonly (readonly string[])[] = [
  ["slack:user:T1:UAY", "github:user:ay-rod", "linear:user:L-AY"],
  ["slack:user:T1:UJY", "github:user:johnyeocx"],
  ["slack:user:T1:UOW", "github:user:og2701"],
  ["slack:user:T1:UTA", "github:user:SirTenzin"],
  ["slack:user:T1:USA", "github:user:sam"],
];

const pairsOf = (actors: readonly string[]) =>
  actors.flatMap((left, index) =>
    actors.slice(index + 1).map((right) => [left, right].toSorted().join(" "))
  );

const TRUE_PAIRS = new Set(SAME_PERSON.flatMap(pairsOf));

export const precisionRecall = (groups: readonly (readonly string[])[]) => {
  const found = new Set(groups.flatMap(pairsOf));
  const hits = [...found].filter((pair) => TRUE_PAIRS.has(pair)).length;
  return {
    precision: found.size === 0 ? 1 : hits / found.size,
    recall: hits / TRUE_PAIRS.size,
  };
};
