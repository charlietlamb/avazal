import type { OrgRun } from "../../../../src/links/extract";
import type { LinkRel } from "../../../../src/links/link";
import type { LinkInput } from "../../../../src/links/link-input";
import { subjectKind } from "../../../../src/links/subject-kind";
import { type Cue, cuesOf } from "./cues";
import { linksOf } from "./links";

const SOFT = /\/pr-number$/u;
const PULL = /\/pull\/\d+$/u;

const ambiguous = (run: OrgRun, target: string) => {
  const suffix = PULL.exec(target)?.[0];
  return (
    !suffix ||
    [...run.state.index.subjects.keys()].filter((subject) =>
      subject.endsWith(suffix)
    ).length > 1
  );
};

const keyOf = (ticket: string) => ticket.slice(ticket.indexOf(":") + 1);

const CLOSING = /^(?:fixes|implements)\//u;

const SQUASHED = /\(#(\d+)\)\s*$/u;

const squashedInto = (focal: LinkInput, target: string) => {
  const number = SQUASHED.exec(
    (focal.title ?? focal.text ?? "").split("\n")[0] ?? ""
  )?.[1];
  return number !== undefined && target.endsWith(`/pull/${number}`);
};

const keyRelation = (
  focal: LinkInput,
  target: string,
  method: string
): LinkRel | undefined => {
  const source = subjectKind(focal.subject);
  if (source === "commit" && subjectKind(target) === "pr") {
    return squashedInto(focal, target) ? "implements" : undefined;
  }
  return source === "pr" &&
    subjectKind(target) === "ticket" &&
    !CLOSING.test(method) &&
    !new RegExp(`\\b${RegExp.escape(keyOf(target))}\\b`, "iu").test(
      focal.title ?? ""
    )
    ? "refs"
    : undefined;
};

export const cuesSplit = (run: OrgRun, focal: LinkInput, fit = false) => {
  const found = cuesOf(run, focal);
  const chat = subjectKind(focal.subject) === "message";
  const soft = found.filter(
    ({ method, target }) =>
      chat && SOFT.test(method) && (!fit || ambiguous(run, target))
  );
  const firm = found.filter((cue) => !soft.includes(cue));
  const textual = firm.filter(({ relation, named }) => !relation || named);
  const picked = (cues: readonly Cue[], listed?: number) =>
    linksOf(
      focal.subject,
      cues.map(({ target, method, relation }) => {
        const shaped = relation ?? keyRelation(focal, target, method);
        return {
          target,
          confidence: 1,
          evidence: [`cue:${method}`],
          ...(shaped ? { relation: shaped } : {}),
        };
      }),
      listed
    );
  return {
    soft: new Set(soft.map(({ target }) => target)),
    structural: picked(firm.filter(({ relation }) => relation)),
    links: picked(
      firm.filter(({ relation }) => !relation),
      subjectKind(focal.subject) === "deploy" ? textual.length : undefined
    ),
  };
};
