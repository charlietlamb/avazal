import type { HardActorTruth } from "../../../fixtures/linking/hard-set";
import type { Rng } from "./prng";
import type { Person } from "./types";

const FIRST_NAMES =
  `ada ben cara dev eli fay gus hana ivan june kofi lena milo nia omar pia quin ravi sana theo uma vic wren xavi yara zane
alma bruno chloe dario ewa felix gita hugo ines jonas kira leo maya nico orla pablo rhea sven tala uri vera wade xena yusuf zora
anya basil cleo dmitri elsa farid greta hiro isla jack keiko luca mira noor otto petra rafa sofia tomas ulla vik willa xiu yael zeke`.split(
    /\s+/
  );

const LAST_NAMES =
  "okafor lindqvist marchetti tanaka hartley novak delgado ferreira abara whitlock szymanski haddad kowalczyk brennan osei vasquez ishikawa moreau castellano pereira nakamura redmond ibarra volkov sutherland".split(
    " "
  );

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

export const makePerson = (
  rng: Rng,
  orgId: string,
  slug: string,
  team: string,
  global: number
): Person => {
  const first = FIRST_NAMES[global % FIRST_NAMES.length] as string;
  const last = LAST_NAMES[(global * 7) % LAST_NAMES.length] as string;
  const name = `${capital(first)} ${capital(last)}`;
  const email = `${first}.${last}@${slug}.com`;
  const github = String(1_000_000 + rng.int(9_000_000));
  const git = [
    { key: `git:author:${rng.hex(12)}`, email },
    ...(rng.chance(0.4)
      ? [
          {
            key: `git:author:${rng.hex(12)}`,
            email: `${github}+${first}@users.noreply.github.com`,
          },
        ]
      : []),
  ];
  const slack = `slack:user:${team}:U${rng.hex(8).toUpperCase()}`;
  const linear = `linear:user:${rng.hex(12)}`;
  const agent = `agent:operator:${github}`;
  const verified = rng.chance(0.8);
  return {
    agent,
    email,
    first,
    git,
    linear,
    name,
    slack,
    verified,
    github: `github:user:${github}`,
    truth: {
      orgId,
      displayName: name,
      personId: `per_${slug.replaceAll("-", "_")}_${global}`,
      verifiedEmails: verified ? [email] : [],
      actorKeys: [
        slack,
        `github:user:${github}`,
        linear,
        agent,
        ...git.map(({ key }) => key),
      ],
    },
  };
};

const hintsFor = (person: Person, actor: string): HardActorTruth["hints"] => {
  const commit = person.git.find(({ key }) => key === actor);
  if (commit) {
    return {
      displayName: person.name,
      email: commit.email,
      emailVerifiedBy: "self-asserted",
    };
  }
  return person.verified && !actor.startsWith("agent:")
    ? {
        displayName: person.name,
        email: person.email,
        emailVerifiedBy: "provider",
      }
    : { displayName: person.name };
};

export const actorTruths = (people: readonly Person[]): HardActorTruth[] =>
  people.flatMap((person) =>
    person.truth.actorKeys.map((actor) => ({
      actor,
      hints: hintsFor(person, actor),
      orgId: person.truth.orgId,
      personId: person.truth.personId,
    }))
  );
