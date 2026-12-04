import { orgId } from "../fixture-event";
import type { HardActorTruth, HardPerson } from "./hard-set";
import {
  gitIdentities,
  guestSlack,
  type Person,
  rosterOf,
  vendorLinear,
} from "./hard-roster";
import { HOT_ORG, ORG_COUNT } from "./hard-world";

const members = () =>
  Array.from({ length: ORG_COUNT }, (_, org) => rosterOf(org)).flat();

export const hardPeople = (): HardPerson[] =>
  members().map((person) => ({
    orgId: orgId(person.org),
    personId: person.personId,
    displayName: person.name,
    actorKeys: person.verified
      ? [person.slack, ...(person.githubLinked ? [person.github] : [])]
      : [],
    verifiedEmails: person.verified ? [person.email] : [],
  }));

const memberTruths = (person: Person): HardActorTruth[] => {
  const base = { orgId: orgId(person.org), personId: person.personId };
  return [
    { ...base, actor: person.slack, hints: { displayName: person.name } },
    { ...base, actor: person.github, hints: { displayName: person.name } },
    {
      ...base,
      actor: person.linear,
      hints: { email: person.email, emailVerifiedBy: "provider" },
    },
  ];
};

const outsiderTruths = (): HardActorTruth[] => {
  const base = { orgId: orgId(HOT_ORG) };
  return [
    {
      ...base,
      actor: guestSlack().actor,
      personId: null,
      hints: { displayName: guestSlack().displayName },
    },
    {
      ...base,
      actor: vendorLinear.actor,
      personId: null,
      hints: { email: vendorLinear.email, emailVerifiedBy: "provider" },
    },
    ...gitIdentities().map(
      ({ actor, name, email, personId }): HardActorTruth => ({
        ...base,
        actor,
        personId,
        hints: { displayName: name, email, emailVerifiedBy: "self-asserted" },
      })
    ),
  ];
};

export const hardActorTruths = (
  used: ReadonlySet<string>
): HardActorTruth[] =>
  [...members().flatMap(memberTruths), ...outsiderTruths()].filter(
    ({ actor }) => used.has(actor)
  );
