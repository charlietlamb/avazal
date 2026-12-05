import type { LinkInput } from "../../../../src/links/link-input";
import type { OrgIndex, SubjectInfo } from "../../../../src/links/org-index";
import { isAnchor, subjectKind } from "../../../../src/links/subject-kind";
import type { AsOfView } from "../../arena/contract";

const BODY = 400;
const SCHEME = /^\w+:/u;

export interface Item {
  readonly anchor: string;
  readonly card: string;
  readonly members: readonly SubjectInfo[];
}

const iso = (ms: number | undefined) =>
  ms === undefined ? undefined : new Date(ms).toISOString().slice(0, 16);

const stateOf = (info: SubjectInfo) => {
  if (info.mergedAt !== undefined) {
    return `merged ${iso(info.mergedAt)}`;
  }
  return info.terminalAt === undefined
    ? "open"
    : `closed ${iso(info.terminalAt)}`;
};

const lineOf = (info: SubjectInfo) =>
  `${info.kind === "pr" ? "PR" : "Ticket"} ${info.subject.replace(SCHEME, "")} (${stateOf(info)}, opened ${iso(info.first)}): ${info.title}${info.body.trim() ? ` — ${info.body.trim().slice(0, BODY)}` : ""}`;

const cardOf = (members: readonly SubjectInfo[]) =>
  members.map(lineOf).join("\n");

const preferred = (members: readonly SubjectInfo[]) =>
  members.find(({ kind }) => kind === "pr") ?? members[0];

const targetKinds = (focal: LinkInput) =>
  subjectKind(focal.subject) === "pr"
    ? new Set(["ticket"])
    : new Set(["pr", "ticket"]);

export const itemsOf = (
  index: OrgIndex,
  view: AsOfView,
  focal: LinkInput
): Item[] => {
  const kinds = targetKinds(focal);
  const eligible = (subject: string) => {
    const info = index.subjects.get(subject);
    return info &&
      isAnchor(info.kind) &&
      kinds.has(info.kind) &&
      subject !== focal.subject
      ? info
      : undefined;
  };
  const grouped = kinds.has("pr") ? view.workItems() : [];
  const seen = new Set<string>();
  const items: Item[] = [];
  const push = (members: readonly SubjectInfo[]) => {
    const fresh = members.filter(({ subject }) => !seen.has(subject));
    const head = preferred(fresh);
    if (head) {
      for (const { subject } of fresh) {
        seen.add(subject);
      }
      items.push({ anchor: head.subject, members: fresh, card: cardOf(fresh) });
    }
  };
  for (const { subjects } of grouped) {
    push(subjects.flatMap((subject) => eligible(subject) ?? []));
  }
  for (const subject of index.subjects.keys()) {
    const info = eligible(subject);
    if (info && !seen.has(subject)) {
      push([info]);
    }
  }
  return items;
};
