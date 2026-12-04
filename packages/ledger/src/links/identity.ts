import type { LinkInput } from "./link-input";
import type { Proposal } from "./proposal";

export interface Member {
  readonly actorKeys: readonly string[];
  readonly displayName: string;
  readonly personId: string;
  readonly verifiedEmails: readonly string[];
}

export interface OrgMember extends Member {
  readonly orgId: string;
}

export interface ActorHint {
  readonly actor: string;
  readonly claimedEmails: Set<string>;
  events: number;
  readonly names: Set<string>;
  readonly verifiedEmails: Set<string>;
}

const normalize = (value: string) => value.trim().toLowerCase();

const field = (data: LinkInput["data"], path: readonly string[]) => {
  let value: unknown = data;
  for (const key of path) {
    value =
      value && typeof value === "object"
        ? (value as Record<string, unknown>)[key]
        : undefined;
  }
  return typeof value === "string" && value.length > 0 ? value : undefined;
};

const verifiedEmailOf = (input: LinkInput) =>
  input.type.startsWith("linear.")
    ? field(input.data, ["actor", "email"])
    : undefined;

export const ownerEmailsOf = (input: LinkInput) =>
  input.type.startsWith("linear.")
    ? [
        field(input.data, ["assigneeEmail"]),
        field(input.data, ["creatorEmail"]),
      ].filter((email): email is string => email !== undefined)
    : [];

const claimedEmailOf = (input: LinkInput) =>
  input.type.startsWith("github.commit")
    ? field(input.data, ["authorEmail"])
    : undefined;

const nameOf = (input: LinkInput) =>
  field(input.data, ["displayName"]) ??
  field(input.data, ["actor", "name"]) ??
  (input.type.startsWith("github.commit")
    ? field(input.data, ["authorName"])
    : undefined);

export class Directory {
  readonly members = new Map<string, Member>();
  readonly hints = new Map<string, ActorHint>();
  private readonly byActor = new Map<string, string>();
  private readonly byEmail = new Map<string, Set<string>>();

  constructor(members: readonly Member[]) {
    for (const member of members) {
      this.members.set(member.personId, member);
      for (const actor of member.actorKeys) {
        this.byActor.set(actor, member.personId);
      }
      for (const email of member.verifiedEmails) {
        const owners = this.byEmail.get(normalize(email)) ?? new Set<string>();
        owners.add(member.personId);
        this.byEmail.set(normalize(email), owners);
      }
    }
  }

  person(actor: string | undefined) {
    return actor ? this.byActor.get(actor) : undefined;
  }

  isAccount(actor: string) {
    return [...this.members.values()].some((member) =>
      member.actorKeys.includes(actor)
    );
  }

  owners(email: string) {
    return [...(this.byEmail.get(normalize(email)) ?? [])];
  }

  soleOwner(email: string) {
    const owners = this.owners(email);
    return owners.length === 1 ? owners[0] : undefined;
  }

  observe(input: LinkInput): Proposal[] {
    const actor = input.actor;
    if (!actor) {
      return [];
    }
    const hint = this.hintFor(actor);
    hint.events += 1;
    const name = nameOf(input);
    if (name) {
      hint.names.add(name);
    }
    const claimed = claimedEmailOf(input);
    if (claimed) {
      hint.claimedEmails.add(normalize(claimed));
    }
    const verified = verifiedEmailOf(input);
    if (!verified || this.byActor.has(actor)) {
      return [];
    }
    hint.verifiedEmails.add(normalize(verified));
    const owners = this.owners(verified);
    if (owners.length !== 1) {
      return [];
    }
    const [personId] = owners as [string];
    this.byActor.set(actor, personId);
    return [
      {
        from: input.id,
        fromSubject: actor,
        to: personId,
        rel: "same_person",
        method: "verified-email",
        evidence: { eventId: input.id, field: "data.actor.email" },
      },
    ];
  }

  private hintFor(actor: string) {
    const existing = this.hints.get(actor);
    if (existing) {
      return existing;
    }
    const hint: ActorHint = {
      actor,
      names: new Set(),
      verifiedEmails: new Set(),
      claimedEmails: new Set(),
      events: 0,
    };
    this.hints.set(actor, hint);
    return hint;
  }
}
