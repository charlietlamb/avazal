import type { MatchProfile } from "../../src/identity/match/pair-score";

interface Human {
  readonly email?: string;
  readonly github?: readonly [login: string, name?: string, commits?: true];
  readonly gmail?: string;
  readonly linear?: string;
  readonly slack?: readonly [name: string, email?: true];
}

const H = (human: Human) => human;

const HUMANS: readonly Human[] = [
  H({
    email: "owen@acme.dev",
    slack: ["Owen"],
    github: ["og2701", "Owen Greenhalgh"],
  }),
  H({
    email: "john@acme.dev",
    slack: ["John"],
    github: ["johnyeocx", "John Yeo"],
  }),
  H({
    email: "ayush@acme.dev",
    slack: ["Ayush", true],
    github: ["ay-rod", "Ayush"],
    linear: "Ayush Rodrigues",
  }),
  H({
    email: "tanvir@acme.dev",
    slack: ["Tanvir Ahmed"],
    github: ["SirTenzin", "amianthus"],
  }),
  H({
    email: "charlie@acme.dev",
    slack: ["Charlie Lamb", true],
    github: ["charlietlamb", "Charlie Lamb", true],
    linear: "Charlie Lamb",
    gmail: "charlie@acme.dev",
  }),
  H({
    email: "sam.r@acme.dev",
    slack: ["Sam Rivera"],
    github: ["samr", "Sam Rivera"],
  }),
  H({ email: "sam.k@acme.dev", slack: ["Sam Kim"], github: ["skim-dev"] }),
  H({
    email: "priya@acme.dev",
    slack: ["Priya", true],
    github: ["pshah", "Priya Shah", true],
    linear: "Priya Shah",
  }),
  H({ email: "li@acme.dev", slack: ["Li Wei"], github: ["lwei"] }),
  H({
    email: "maria@acme.dev",
    slack: ["María José Núñez"],
    github: ["mjnunez", "Maria Jose Nunez"],
  }),
  H({
    email: "dan@acme.dev",
    slack: ["Dan", true],
    github: ["dbrown", "Daniel Brown", true],
  }),
  H({
    email: "dan.o@acme.dev",
    slack: ["Daniel Ortiz"],
    github: ["dortiz", "Daniel Ortiz"],
  }),
  H({ email: "eve@acme.dev", slack: ["Eve Adams"], linear: "Eve Adams" }),
  H({ email: "felix@acme.dev", github: ["fx", "Felix"], linear: "Felix Wong" }),
  H({
    email: "grace@acme.dev",
    slack: ["Grace Hopper", true],
    gmail: "grace@acme.dev",
  }),
  H({ email: "hiro@acme.dev", slack: ["Hiro"], github: ["hiro-t"] }),
  H({
    email: "ivan@acme.dev",
    slack: ["Ivan Petrov"],
    github: ["ivanp", "Ivan Petrov"],
    linear: "Ivan",
  }),
  H({
    email: "jess@acme.dev",
    slack: ["Jess"],
    github: ["jessicam", "Jessica Moore"],
  }),
  H({
    email: "kai@acme.dev",
    slack: ["Kai", true],
    github: ["kai-l", "Kai Lee", true],
  }),
  H({ email: "leo@acme.dev", slack: ["Leo Martin"], github: ["leomartin"] }),
  H({
    email: "mo@acme.dev",
    slack: ["Mo"],
    github: ["mohammed-a", "Mohammed Ali"],
  }),
  H({
    email: "nina@acme.dev",
    slack: ["Nina Rossi"],
    github: ["nrossi", "Nina R"],
  }),
  H({
    email: "omar@acme.dev",
    slack: ["Omar"],
    github: ["omar-k"],
    linear: "Omar Khan",
  }),
  H({ email: "pat@acme.dev", github: ["patq", "Pat Quinn"] }),
  H({ email: "ravi@acme.dev", slack: ["Ravi Patel"] }),
  H({ email: "sara@client.io", gmail: "sara@client.io" }),
  H({ email: "tom@client.io", gmail: "tom@client.io", slack: ["Tom"] }),
  H({
    email: "uma@acme.dev",
    slack: ["Uma"],
    github: ["uma-s", "Uma Singh"],
    linear: "Uma Singh",
  }),
  H({
    email: "vic@acme.dev",
    slack: ["Victor Hugo"],
    github: ["vhugo", "Victor Hugo"],
  }),
  H({
    email: "wen@acme.dev",
    slack: ["Wen", true],
    linear: "Wen Zhao",
    gmail: "wen@acme.dev",
  }),
];

const BOTS: readonly MatchProfile[] = [
  { actor: "linear:user:L-CAPY", emails: [], names: ["Capy"] },
  { actor: "github:user:ghost", emails: [], names: ["ghost"] },
  { actor: "github:user:claude", emails: [], names: ["claude", "Claude"] },
  {
    actor: "github:user:cursoragent",
    emails: [],
    names: ["cursoragent", "Cursor Agent"],
  },
  {
    actor: "github:user:devin-ai-integration[bot]",
    emails: [],
    names: ["Devin"],
  },
  { actor: "slack:user:T1:USLACKBOT", emails: [], names: ["Slackbot"] },
  { actor: "slack:bot:T1:BCLAUDE", emails: [], names: ["Claude"] },
  {
    actor: "email:user:noreply@github.com",
    emails: ["noreply@github.com"],
    names: ["GitHub"],
  },
  {
    actor: "email:user:notifications@linear.app",
    emails: ["notifications@linear.app"],
    names: ["Linear"],
  },
];

const accountsOf = (human: Human, index: number): MatchProfile[] => {
  const [login, githubName, commits] = human.github ?? [];
  const [slackName, slackEmail] = human.slack ?? [];
  const accounts: (MatchProfile | false | undefined | "")[] = [
    slackName && {
      actor: `slack:user:T1:U${index}`,
      emails: slackEmail && human.email ? [human.email] : [],
      names: [slackName],
    },
    login && {
      actor: `github:user:${login}`,
      emails: commits && human.email ? [human.email] : [],
      names: [login, ...(githubName ? [githubName] : [])],
    },
    human.linear && {
      actor: `linear:user:L${index}`,
      emails: [],
      names: [human.linear],
    },
    human.gmail && {
      actor: `email:user:${human.gmail}`,
      emails: [human.gmail],
      names: [human.gmail.split("@")[0] ?? ""],
    },
  ];
  return accounts.filter((account): account is MatchProfile => !!account);
};

const TRUTH = HUMANS.map(accountsOf);

export const QUALITY_ORG: readonly MatchProfile[] = [...TRUTH.flat(), ...BOTS];

const pairsOf = (actors: readonly string[]) =>
  actors.flatMap((left, index) =>
    actors.slice(index + 1).map((right) => [left, right].toSorted().join(" "))
  );

const TRUE_PAIRS = new Set(
  TRUTH.flatMap((accounts) => pairsOf(accounts.map(({ actor }) => actor)))
);

const BOT_ACTORS = new Set(BOTS.map(({ actor }) => actor));

export const scoreGroups = (groups: readonly (readonly string[])[]) => {
  const found = new Set(groups.flatMap(pairsOf));
  const hits = [...found].filter((pair) => TRUE_PAIRS.has(pair)).length;
  return {
    found: found.size,
    truth: TRUE_PAIRS.size,
    hits,
    botPairs: [...found].filter((pair) =>
      pair.split(" ").some((actor) => BOT_ACTORS.has(actor))
    ).length,
  };
};
