import type { LinkModel } from "../model/link-model";
import { memoOn } from "../model/memo";
import { ALTERNATIVE, roleOf } from "../model/roles";
import { PATTERN_FLAGS, type Pattern } from "../model/rows";
import { cueOf } from "./cues";
import type { Span } from "./extraction";
import { textFields } from "./fields";
import { attributeOf, type LinkEvent, millisOf, textAt } from "./link-event";

export interface Lookup {
  readonly firstSeen: (subject: string) => number | undefined;
  readonly keyspaceSeen: (subject: string) => boolean;
  readonly linearWorkspace?: (subject: string) => string | null | undefined;
  readonly unscopedLinearKeys?: boolean;
}

const SCOPE = /^[a-z]+:(?:[^/]+\/[^/]+\/|[A-Za-z][A-Za-z0-9]*-)/u;

export const keyspaceOf = (subject: string) => SCOPE.exec(subject)?.[0];

export interface Reference {
  readonly cue: string | undefined;
  readonly path: string;
  readonly pattern: Pattern;
  readonly span: Span;
  readonly target: string;
}

const MAX_SPAN = 200;
const placeholder = /\$<(\w+)(:upper)?>/gu;

const compiled = memoOn((model: LinkModel) =>
  model.patterns.map(
    (pattern) => [pattern, new RegExp(pattern.regex, PATTERN_FLAGS)] as const
  )
);

const expand = (
  template: string,
  groups: Readonly<Record<string, string | undefined>>
) =>
  template
    .split(ALTERNATIVE)
    .map((alternative) => alternative.trim())
    .filter((alternative) =>
      [...alternative.matchAll(placeholder)].every(
        ([, name]) => name !== undefined && groups[name] !== undefined
      )
    )
    .map((alternative) =>
      alternative.replace(placeholder, (_, name: string, upper?: string) => {
        const value = groups[name] ?? "";
        return upper ? value.toUpperCase() : value;
      })
    );

const resolveTarget = (
  pattern: Pattern,
  subjects: readonly string[],
  lookup: Lookup,
  at: number
) => {
  const seenBy = (limit: number) =>
    subjects.find((subject) => {
      const seen = lookup.firstSeen(subject);
      return seen !== undefined && seen <= limit;
    });
  if (pattern.scope !== "exact") {
    return seenBy(at);
  }
  const [only, ...others] = subjects;
  return (
    seenBy(Number.POSITIVE_INFINITY) ??
    (only !== undefined && others.length === 0 && lookup.keyspaceSeen(only)
      ? only
      : undefined)
  );
};

const scanned = (model: LinkModel, event: LinkEvent, pattern: Pattern) =>
  pattern.fields === undefined
    ? textFields(model, event)
    : pattern.fields.flatMap((path) => {
        const value = textAt(event, path);
        return value === undefined ? [] : [{ path, value }];
      });

const slackLabel = /^\|[^<>\r\n]*>/u;

const endOf = (pattern: Pattern, match: RegExpExecArray, value: string) => {
  const end = match.index + match[0].length;
  if (pattern.name !== "url" || value[match.index - 1] !== "<") {
    return end;
  }
  return end + (slackLabel.exec(value.slice(end))?.[0].length ?? 0);
};

const matchesOf = (model: LinkModel, event: LinkEvent) => {
  const repo = attributeOf(event, "repo");
  return compiled(model).flatMap(([pattern, regex]) =>
    scanned(model, event, pattern).flatMap((field) =>
      [...field.value.matchAll(regex)].map((match) => ({
        pattern,
        number: match.groups?.n,
        subjects: expand(pattern.subject, { repo, ...match.groups }),
        workspace: match.groups?.workspace,
        path: field.path,
        cue: cueOf(model, field.value, match.index),
        end: endOf(pattern, match, field.value),
        span: {
          start: match.index,
          end: match.index + Math.min(match[0].length, MAX_SPAN),
        },
      }))
    )
  );
};

type Match = ReturnType<typeof matchesOf>[number];

const withoutUrlSubstrings = (matches: readonly Match[]) =>
  [...Map.groupBy(matches, ({ path }) => path).values()].flatMap((field) => {
    let urlEnd = 0;
    return field
      .sort((a, b) => a.span.start - b.span.start || b.end - a.end)
      .filter((match) => {
        if (match.end <= urlEnd) {
          return false;
        }
        if (match.pattern.name === "url") {
          urlEnd = match.end;
        }
        return true;
      });
  });

const scopeLinearKeys = (matches: readonly Match[]): Match[] => {
  const explicit = Map.groupBy(
    matches.flatMap(({ path, subjects, workspace }) =>
      workspace === undefined
        ? []
        : subjects.map((subject) => ({ key: `${path}|${subject}`, workspace }))
    ),
    ({ key }) => key
  );
  return matches.flatMap((match) => {
    if (match.workspace !== undefined) {
      return [match];
    }
    const workspaces = new Set(
      match.subjects.flatMap((subject) =>
        (explicit.get(`${match.path}|${subject}`) ?? []).map(
          ({ workspace }) => workspace
        )
      )
    );
    return workspaces.size > 1
      ? []
      : [{ ...match, workspace: [...workspaces][0] }];
  });
};

const wronglyScopedLinear = (
  match: Pick<Match, "pattern" | "workspace">,
  subject: string,
  lookup: Lookup
) =>
  subject.startsWith("linear:") &&
  (match.pattern.name === "url" || match.workspace !== undefined
    ? lookup.linearWorkspace !== undefined &&
      match.workspace !== lookup.linearWorkspace(subject)
    : lookup.unscopedLinearKeys === false ||
      lookup.linearWorkspace?.(subject) === null);

const oneNamedWork = (
  model: LinkModel,
  matches: readonly Match[],
  lookup: Lookup
) => {
  const references = new Set<string>();
  for (const match of matches) {
    if (match.path !== "text") {
      continue;
    }
    const anchors = match.subjects.filter(
      (subject) => roleOf(model, subject)?.anchor
    );
    if (anchors.length > 0) {
      references.add(anchors.join("|"));
      if (
        anchors.some((subject) => {
          if (!subject.startsWith("linear:")) {
            return false;
          }
          return (
            typeof lookup.linearWorkspace?.(subject) !== "string" ||
            wronglyScopedLinear(match, subject, lookup)
          );
        })
      ) {
        return false;
      }
    } else if (match.pattern.name === "number" && match.number !== undefined) {
      references.add(`number:${match.number}`);
    }
  }
  return references.size === 1;
};

export const references = (
  model: LinkModel,
  event: LinkEvent,
  lookup: Lookup
) => {
  const matches = scopeLinearKeys(
    withoutUrlSubstrings(matchesOf(model, event))
  );
  const singleWork = oneNamedWork(model, matches, lookup);
  const found = matches.flatMap(
    ({
      end: _end,
      number: _number,
      workspace,
      subjects,
      ...match
    }): Reference[] => {
      const target = resolveTarget(
        match.pattern,
        subjects.filter(
          (subject) =>
            !wronglyScopedLinear(
              { pattern: match.pattern, workspace },
              subject,
              lookup
            )
        ),
        lookup,
        millisOf(event)
      );
      return target === undefined || target === event.subject
        ? []
        : [{ ...match, target }];
    }
  );
  const resolved = [
    ...Map.groupBy(found, (ref) => `${ref.target}|${ref.path}`).values(),
  ].flatMap((refs) => {
    const cued = refs.find((ref) => ref.cue !== undefined) ?? refs[0];
    return cued ? [cued] : [];
  });
  return { resolved, singleWork };
};
