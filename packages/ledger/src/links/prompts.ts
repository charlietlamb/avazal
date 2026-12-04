import type { ActorHint, Member } from "./identity";
import type { JudgeQuestion } from "./judge";

export const PROMPT_VERSION = "prompts@2";

export interface IdentityCandidate {
  readonly emailed: boolean;
  readonly emailNamed: boolean;
  readonly member: Member;
  readonly named: boolean;
  readonly shared: number;
}

const SHARED_CAP = 4;

const activity = (events: number) => {
  if (events <= 1) {
    return "once";
  }
  return events <= 5 ? "a few times" : "regularly";
};

export const identityPack = (
  hint: ActorHint,
  candidates: readonly IdentityCandidate[]
): {
  readonly questions: JudgeQuestion[];
  readonly state: Record<string, unknown>;
} => {
  const packed = Object.fromEntries(
    candidates.map((candidate, i) => [
      `candidate_${i + 1}`,
      {
        name: candidate.member.displayName,
        accounts: candidate.member.actorKeys.map((key) => key.split(":")[0]),
        sharedWorkItems: Math.min(candidate.shared, SHARED_CAP),
        commitEmailIsTheirs: candidate.emailed,
        commitEmailSpellsTheirName: candidate.emailNamed,
      },
    ])
  );
  return {
    state: {
      actor: {
        platform: hint.actor.split(":")[0],
        names: [...hint.names].sort(),
        activity: activity(hint.events),
      },
      candidates: packed,
    },
    questions: candidates.map((_, i) => ({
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
