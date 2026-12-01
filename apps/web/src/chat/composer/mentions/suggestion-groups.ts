import type { Suggestion } from "@/chat/composer/mentions/autocomplete";

interface Kinded {
  readonly kind: string;
}

const LABEL: Readonly<Record<Suggestion["kind"], string | null>> = {
  member: "People",
  group: "Groups",
  channel: "Channels",
  object: "Email, events and files",
  run: "Agent runs",
  emoji: "Emoji",
  command: null,
  broadcast: null,
};

interface SuggestionEntry<S> {
  readonly index: number;
  readonly suggestion: S;
}

export interface SuggestionGroup<S extends Kinded = Suggestion> {
  readonly entries: readonly SuggestionEntry<S>[];
  readonly kind: S["kind"];
  readonly label: string | null;
}

export const groupRuns = <S extends Kinded>(
  suggestions: readonly S[],
  labelOf: (kind: S["kind"]) => string | null
): readonly SuggestionGroup<S>[] => {
  const groups: SuggestionGroup<S>[] = [];
  suggestions.forEach((suggestion, index) => {
    const last = groups.at(-1);
    const entry = { index, suggestion };
    if (last?.kind === suggestion.kind) {
      groups[groups.length - 1] = {
        ...last,
        entries: [...last.entries, entry],
      };
      return;
    }
    groups.push({
      kind: suggestion.kind,
      label: labelOf(suggestion.kind),
      entries: [entry],
    });
  });
  return groups;
};

export const suggestionGroups = (suggestions: readonly Suggestion[]) =>
  groupRuns(suggestions, (kind) => LABEL[kind]);
