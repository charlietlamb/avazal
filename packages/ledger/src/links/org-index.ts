import type { LinkInput } from "./link-input";
import {
  isAnchor,
  pullParts,
  type SubjectKind,
  subjectKind,
} from "./subject-kind";
import { tokens } from "./text-tokens";

export interface SubjectInfo {
  author: string | undefined;
  body: string;
  first: number;
  readonly kind: SubjectKind;
  last: number;
  mergedAt: number | undefined;
  readonly people: Set<string>;
  readonly subject: string;
  terminalAt: number | undefined;
  terms: readonly string[];
  readonly title: string;
}

export interface ThreadInfo {
  author: string | undefined;
  first: number;
  last: number;
  messages: number;
  readonly people: Set<string>;
  readonly root: string;
  readonly terms: Set<string>;
  text: string;
}

const BODY_LIMIT = 2000;
const terminalState =
  /^(?:done|completed?|closed|cancel+ed|merged|shipped|released)$/iu;

const mergedState = /^merged$/iu;

const stateOf = (data: LinkInput["data"]) =>
  String(data?.state ?? data?.status ?? "");

const isTerminal = (input: LinkInput) =>
  input.type.endsWith(".merged") ||
  input.type.endsWith(".closed") ||
  terminalState.test(stateOf(input.data));

const isMerged = (input: LinkInput) =>
  input.type.endsWith(".merged") ||
  input.data?.merged === true ||
  mergedState.test(stateOf(input.data));

const add = <K, V>(map: Map<K, Set<V>>, key: K, value: V) => {
  const set = map.get(key) ?? new Set<V>();
  set.add(value);
  map.set(key, set);
};

const anchorTitle = (input: LinkInput) =>
  typeof input.data?.title === "string" ? input.data.title : input.title;

const fileTitles = (data: LinkInput["data"]) =>
  Array.isArray(data?.files)
    ? data.files
        .map((file: unknown) =>
          file && typeof file === "object" && "title" in file
            ? String(file.title)
            : ""
        )
        .join(" ")
    : "";

export const branchSlot = (repo: string | undefined, branch: string) =>
  `branch:${repo?.toLowerCase() ?? "*"}:${branch.toLowerCase()}`;

const branchSlots = (repo: string, branch: string) => [
  branchSlot(repo, branch),
  branchSlot(undefined, branch),
];

export class OrgIndex {
  readonly subjects = new Map<string, SubjectInfo>();
  readonly threads = new Map<string, ThreadInfo>();
  readonly prNumbers = new Map<number, Set<string>>();
  readonly postings = new Map<string, Set<string>>();
  readonly shaOwners = new Map<string, Set<string>>();
  readonly branchOwners = new Map<string, Set<string>>();
  readonly anchorsByPerson = new Map<string, Set<string>>();
  anchors = 0;

  observe(input: LinkInput, person: string | undefined, at: number) {
    const existing = this.subjects.get(input.subject);
    const info = existing ?? this.create(input, at);
    if (person) {
      this.attribute(info, person);
      info.author ??= person;
    }
    info.first = Math.min(info.first, at);
    info.last = Math.max(info.last, at);
    if (info.terminalAt === undefined && isTerminal(input)) {
      info.terminalAt = at;
    }
    if (info.mergedAt === undefined && isMerged(input)) {
      info.mergedAt = at;
    }
    if (
      input.text &&
      info.body.length < BODY_LIMIT &&
      !info.body.includes(input.text)
    ) {
      info.body = `${info.body} ${input.text}`.slice(0, BODY_LIMIT);
    }
    if (isAnchor(info.kind) && info.terms.length === 0) {
      info.terms = tokens(`${info.title} ${info.body}`);
      this.anchors += 1;
      for (const term of info.terms) {
        add(this.postings, term, info.subject);
      }
    }
    return { info, isNew: existing === undefined };
  }

  thread(
    root: string,
    input: LinkInput,
    person: string | undefined,
    at: number
  ) {
    const thread = this.threads.get(root) ?? {
      root,
      text: "",
      author: person,
      people: new Set<string>(),
      terms: new Set<string>(),
      first: at,
      last: at,
      messages: 0,
    };
    this.threads.set(root, thread);
    const line = [input.text ?? "", fileTitles(input.data)].join(" ");
    thread.text = `${thread.text}\n${line}`.slice(-BODY_LIMIT * 2);
    for (const term of tokens(line)) {
      thread.terms.add(term);
    }
    if (person) {
      thread.people.add(person);
    }
    thread.first = Math.min(thread.first, at);
    thread.last = Math.max(thread.last, at);
    thread.messages += 1;
    return thread;
  }

  attribute(info: SubjectInfo, person: string) {
    info.people.add(person);
    if (isAnchor(info.kind)) {
      add(this.anchorsByPerson, person, info.subject);
    }
  }

  ownSha(sha: string, subject: string) {
    add(this.shaOwners, sha.toLowerCase(), subject);
  }

  ownBranch(repo: string, branch: string, subject: string) {
    for (const key of branchSlots(repo, branch)) {
      add(this.branchOwners, key, subject);
    }
  }

  idf(term: string) {
    return (
      Math.log(
        (this.anchors + 1) / ((this.postings.get(term)?.size ?? 0) + 1)
      ) + 1
    );
  }

  private create(input: LinkInput, at: number): SubjectInfo {
    const kind = subjectKind(input.subject);
    const info: SubjectInfo = {
      subject: input.subject,
      kind,
      title: anchorTitle(input),
      body: "",
      author: undefined,
      people: new Set(),
      first: at,
      last: at,
      terminalAt: undefined,
      mergedAt: undefined,
      terms: [],
    };
    this.subjects.set(input.subject, info);
    const pull = pullParts(input.subject);
    if (pull) {
      add(this.prNumbers, pull.number, input.subject);
    }
    return info;
  }
}
