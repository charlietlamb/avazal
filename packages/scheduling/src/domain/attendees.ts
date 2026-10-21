import {
  domainOf,
  isFreeMail,
  normalizeAddress,
} from "@avazal/contacts/eligibility";

export interface AttendeeSplit {
  readonly coworkers: readonly string[];
  readonly external: readonly string[];
}

export const splitAttendees = (
  attendees: readonly string[],
  ownAddresses: readonly string[]
): AttendeeSplit => {
  const own = new Set(ownAddresses.map(normalizeAddress));
  const workspaces = new Set(
    [...own]
      .map(domainOf)
      .filter((domain) => domain !== "" && !isFreeMail(domain))
  );
  const others = [...new Set(attendees.map(normalizeAddress))].filter(
    (address) => !own.has(address)
  );
  const inWorkspace = (address: string) => workspaces.has(domainOf(address));
  return {
    coworkers: others.filter(inWorkspace),
    external: others.filter((address) => !inWorkspace(address)),
  };
};
