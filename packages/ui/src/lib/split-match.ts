export interface MatchParts {
  readonly after: string;
  readonly before: string;
  readonly match: string;
}

export const splitMatch = (text: string, query: string): MatchParts => {
  const at =
    query === "" ? -1 : text.toLowerCase().indexOf(query.toLowerCase());
  return at < 0
    ? { before: text, match: "", after: "" }
    : {
        before: text.slice(0, at),
        match: text.slice(at, at + query.length),
        after: text.slice(at + query.length),
      };
};
