import type { Rng } from "./prng";

interface Term {
  readonly plain: readonly string[];
  readonly tech: readonly string[];
}

export interface Domain {
  readonly changes: readonly Term[];
  readonly codes: readonly string[];
  readonly entities: readonly Term[];
  readonly name: string;
  readonly scopes: readonly Term[];
}

export interface Concept {
  readonly change: Term;
  readonly domain: Domain;
  readonly entity: Term;
  readonly id: string;
  readonly scope: Term;
}

const SECTION = /^@/m;
const SENTENCE_START = /^[A-Z][a-z]/;
const LONG_WORD = /^[a-z]{6,}$/;
const TRAILING_DOT = /\.$/;

export type Templates = Readonly<Record<string, readonly string[]>>;
export type Vars = Readonly<Record<string, string | number>>;

export const parseDomains = (text: string): Domain[] =>
  text
    .split(SECTION)
    .filter((section) => section.trim())
    .map((section) => {
      const [name = "", ...lines] = section.trim().split("\n");
      const rows = lines.map((line) => line.split("|"));
      const terms = (kind: string) =>
        rows
          .filter(([row]) => row === kind)
          .map(([, ...fields]) => ({
            tech: fields.slice(0, 2),
            plain: fields.slice(2),
          }));
      return {
        name,
        codes: rows.find(([row]) => row === "t")?.slice(1) ?? [],
        entities: terms("e"),
        changes: terms("c"),
        scopes: terms("s"),
      };
    });

export const parseTemplates = (...texts: string[]): Templates => {
  const lines = texts
    .flatMap((text) => text.trim().split("\n"))
    .filter(Boolean);
  const grouped = Object.groupBy(lines, (line) => line.split("|")[0] as string);
  return Object.fromEntries(
    Object.entries(grouped).map(([kind, rows]) => [
      kind,
      (rows ?? []).map((row) =>
        row.slice(kind.length + 1).replaceAll("~", "\n")
      ),
    ])
  );
};

const fill = (template: string, vars: Vars) =>
  template.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = vars[name];
    if (value === undefined) {
      throw new Error(`template variable ${name} missing in: ${template}`);
    }
    return String(value);
  });

export const say = (
  templates: Templates,
  rng: Rng,
  kind: string,
  vars: Vars = {}
) => {
  const options = templates[kind];
  if (!options) {
    throw new Error(`template kind ${kind} missing`);
  }
  return fill(rng.pick(options), vars);
};

export const concepts = (domain: Domain): Concept[] =>
  domain.entities.flatMap((entity, entityIndex) =>
    domain.changes.flatMap((change, changeIndex) =>
      domain.scopes.map((scope, scopeIndex) => ({
        domain,
        entity,
        change,
        scope,
        id: `${domain.name}/${entityIndex}.${changeIndex}.${scopeIndex}`,
      }))
    )
  );

export const tech = (concept: Concept, variant: 0 | 1) =>
  `${fill(concept.change.tech[variant] as string, {
    e: concept.entity.tech[variant] as string,
  })} ${concept.scope.tech[variant]}`;

export const plain = (concept: Concept, rng: Rng) =>
  `${fill(rng.pick(concept.change.plain), {
    e: rng.pick(concept.entity.plain),
  })} ${rng.pick(concept.scope.plain)}`;

const EMOJI = [
  ":eyes:",
  ":+1:",
  ":fire:",
  ":thinking_face:",
  ":pray:",
  ":sweat_smile:",
  ":rocket:",
  ":white_check_mark:",
];

export const casual = (rng: Rng, text: string) => {
  const lowered =
    SENTENCE_START.test(text) && rng.chance(0.7)
      ? text.charAt(0).toLowerCase() + text.slice(1)
      : text;
  const typos = lowered
    .split(" ")
    .map((word) =>
      LONG_WORD.test(word) && rng.chance(0.04)
        ? `${word.slice(0, 2)}${word.charAt(3)}${word.charAt(2)}${word.slice(4)}`
        : word
    )
    .join(" ");
  const trimmed = rng.chance(0.5) ? typos.replace(TRAILING_DOT, "") : typos;
  return rng.chance(0.15) ? `${trimmed} ${rng.pick(EMOJI)}` : trimmed;
};
