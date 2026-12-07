import type { LinkModel } from "../model/link-model";
import { memoOn } from "../model/memo";
import { ALTERNATIVE } from "../model/roles";
import { PATTERN_FLAGS, type Pattern } from "../model/rows";
import { cueOf } from "./cues";
import type { Span } from "./extraction";
import { textFields } from "./fields";
import { attributeOf, type LinkEvent, millisOf, textAt } from "./link-event";

export interface Lookup {
  readonly firstSeen: (subject: string) => number | undefined;
  readonly keyspaceSeen: (subject: string) => boolean;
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

export const references = (
  model: LinkModel,
  event: LinkEvent,
  lookup: Lookup
): Reference[] => {
  const repo = attributeOf(event, "repo");
  const found = compiled(model).flatMap(([pattern, regex]) =>
    scanned(model, event, pattern).flatMap((field) =>
      [...field.value.matchAll(regex)].flatMap((match): Reference[] => {
        const target = resolveTarget(
          pattern,
          expand(pattern.subject, { repo, ...match.groups }),
          lookup,
          millisOf(event)
        );
        return target === undefined || target === event.subject
          ? []
          : [
              {
                pattern,
                target,
                path: field.path,
                cue: cueOf(model, field.value, match.index),
                span: {
                  start: match.index,
                  end: match.index + Math.min(match[0].length, MAX_SPAN),
                },
              },
            ];
      })
    )
  );
  return [
    ...Map.groupBy(found, (ref) => `${ref.target}|${ref.path}`).values(),
  ].flatMap((refs) => {
    const cued = refs.find((ref) => ref.cue !== undefined) ?? refs[0];
    return cued ? [cued] : [];
  });
};
