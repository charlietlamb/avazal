import { Effect } from "effect";
import type { Group } from "../../src/links/candidates";
import type { LinkInput } from "../../src/links/link-input";
import { findMentions } from "../../src/links/mentions";
import { threadRootOf } from "../../src/links/structural";
import { pullParts } from "../../src/links/subject-kind";

import type { World } from "./corpus";
import { asOfCandidates, sourcesOf } from "./regression-candidates";

const DAY = 86_400_000;
const mentionsIn = (text: string) => findMentions([["text", text]], false);
const targets = (text: string, target: string) =>
  mentionsIn(text).some(({ kind, target: cue }) => {
    const pr = pullParts(target);
    if (kind === "pr-number") {
      return cue === pr?.number;
    }
    if (kind === "repo-number") {
      return cue === `${pr?.repo}#${pr?.number}`;
    }
    return cue === target || cue === target.slice(target.indexOf(":") + 1);
  });
const channelOf = ({ subject }: LinkInput) =>
  subject.slice(0, subject.lastIndexOf("/"));
const timeOf = ({ occurredAt }: LinkInput) => Date.parse(occurredAt);

export const isSlack = ({ subject }: Pick<LinkInput, "subject">) =>
  subject.startsWith("slack:");
export const identifierBearing = ({ text }: LinkInput) =>
  mentionsIn(text ?? "").length > 0;

const scopeOf = (input: LinkInput, focal: LinkInput) => {
  if (threadRootOf(input) === threadRootOf(focal)) {
    return "thread";
  }
  return channelOf(input) === channelOf(focal) ? "channel" : "other channel";
};

export const earlierMessages = (
  focal: LinkInput,
  inputs: readonly LinkInput[]
) =>
  inputs
    .filter(
      (input) =>
        isSlack(input) &&
        input.organizationId === focal.organizationId &&
        timeOf(input) < timeOf(focal) &&
        timeOf(input) >= timeOf(focal) - DAY &&
        (channelOf(input) === channelOf(focal) ||
          (focal.actor && input.actor === focal.actor))
    )
    .sort((a, b) => timeOf(b) - timeOf(a))
    .slice(0, 8)
    .reverse()
    .map((input) => ({
      hoursEarlier: (timeOf(focal) - timeOf(input)) / 3_600_000,
      scope: scopeOf(input, focal),
      sameAuthor: Boolean(focal.actor && input.actor === focal.actor),
      text: input.text?.slice(0, 500) ?? "",
    }));

const focusGroups = (
  groups: readonly Group[],
  messages: readonly LinkInput[]
) => {
  const byRoot = Map.groupBy(messages, threadRootOf);
  return groups.flatMap((group) => {
    if (group.source.kind !== "thread") {
      return [group];
    }
    return (byRoot.get(group.source.subject) ?? []).flatMap((input) => {
      const text = input.text ?? "";
      const at = timeOf(input);
      if (!group.candidates.length) {
        return [];
      }
      return [
        {
          ...group,
          related: undefined,
          candidates: group.candidates.map((candidate) =>
            candidate.mention && !targets(text, candidate.target.subject)
              ? { ...candidate, mention: undefined }
              : candidate
          ),
          source: {
            ...group.source,
            subject: input.subject,
            text,
            first: at,
            last: at,
            people: new Set(input.actor ? [input.actor] : []),
          },
        },
      ];
    });
  });
};

export const pairedCandidates = (
  world: World,
  messages: readonly LinkInput[]
) =>
  Effect.gen(function* () {
    const github = world.inputs.filter((input) => !isSlack(input));
    const nonSlack = yield* asOfCandidates(
      { ...world, inputs: github },
      sourcesOf(github)
    );
    const focal = yield* Effect.forEach(messages, (input) =>
      asOfCandidates(world, [input]).pipe(
        Effect.map((groups) => focusGroups(groups, [input]))
      )
    );
    return [...nonSlack, ...focal.flat()];
  }).pipe(Effect.withSpan("LinkBench.pairedCandidates"));
