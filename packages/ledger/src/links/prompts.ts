import type { Group } from "./candidates";
import type { ActorHint, Member } from "./identity";
import type { JudgeQuestion } from "./judge";

const sourcePrefix = /^[a-z]+:/u;

const day = (at: number) => new Date(at).toISOString().slice(0, 10);
const clip = (value: string, max: number) =>
  value.length > max ? `${value.slice(0, max)}…` : value;

const kindName = {
  pr: "pull request",
  ticket: "ticket",
  thread: "Slack thread",
};

const linkCriteria = {
  true: "The source discusses, demos, requests changes to, or delivers exactly the work in this candidate: the same change, not merely the same product area, repository, team or vocabulary. A matching PR number, link or key in the source or an attached file's caption counts as strong evidence when nothing contradicts it.",
  false:
    "The source is about different work, only shares wording or area, explicitly says the candidate is unrelated or separate, or the evidence is insufficient to tell.",
};

export interface Packed {
  readonly names: readonly (readonly [
    group: number,
    candidate: number,
    name: string,
  ])[];
  readonly questions: JudgeQuestion[];
  readonly state: Record<string, unknown>;
}

export const packGroups = (
  groups: readonly Group[],
  perGroup: number
): Packed => {
  const state: Record<string, unknown> = {};
  const questions: JudgeQuestion[] = [];
  const names: [number, number, string][] = [];
  groups.forEach((group, g) => {
    const key = `g${g + 1}`;
    const candidates: Record<string, unknown> = {};
    group.candidates.slice(0, perGroup).forEach((candidate, c) => {
      const name = `${key}_candidate_${c + 1}`;
      const target = candidate.target;
      candidates[name] = {
        kind: kindName[group.kind],
        subject: target.subject.replace(sourcePrefix, ""),
        title: clip(target.title, 160),
        description: clip(target.body.trim(), 400),
        opened: day(target.first),
        state:
          target.terminalAt === undefined
            ? "open"
            : `closed ${day(target.terminalAt)}`,
      };
      names.push([g, c, name]);
      questions.push({
        name,
        instructions: `Evaluate only ${name} against source ${key}. Is source ${key} about the same piece of work as ${name}?`,
        criteria: linkCriteria,
      });
    });
    state[key] = {
      source: {
        kind: kindName[group.source.kind],
        started: day(group.source.first),
        text: clip(group.source.text.trim(), 1500),
      },
      candidates,
    };
  });
  return { state, questions, names };
};

export const identityPack = (
  hint: ActorHint,
  members: readonly Member[],
  sharedWork: readonly number[]
): Omit<Packed, "names"> => {
  const candidates = Object.fromEntries(
    members.map((member, i) => [
      `candidate_${i + 1}`,
      {
        name: member.displayName,
        accounts: member.actorKeys.map((key) => key.split(":")[0]),
        emailDomains: member.verifiedEmails.map((email) => email.split("@")[1]),
        sharedWorkItems: sharedWork[i] ?? 0,
      },
    ])
  );
  return {
    state: {
      actor: {
        platform: hint.actor.split(":")[0],
        names: [...hint.names],
        claimedEmails: [...hint.claimedEmails],
        verifiedEmails: [...hint.verifiedEmails],
        events: hint.events,
      },
      candidates,
    },
    questions: members.map((_, i) => ({
      name: `candidate_${i + 1}`,
      instructions: `Evaluate only candidate_${i + 1}. Is this account the same human as candidate_${i + 1}?`,
      criteria: {
        true: "Strong agreement: the same name and repeated shared work items, or an email the person controls, with nothing contradicting it.",
        false:
          "Different people, a shared or common name without corroborating activity, a guest or vendor account, or a self-claimed email that conflicts with the name.",
      },
    })),
  };
};
