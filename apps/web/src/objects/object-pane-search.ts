import { Schema } from "effect";

export const PaneId = Schema.TemplateLiteral(
  Schema.Literal("mthr", "cevt", "doc"),
  "_",
  Schema.String
);
export type PaneId = typeof PaneId.Type;

export const isPaneId = Schema.is(PaneId);

export interface PaneSearch {
  readonly pane?: PaneId;
}

export const validatePaneSearch = (
  search: Record<string, unknown>
): PaneSearch => (isPaneId(search.pane) ? { pane: search.pane } : {});

export const withPane =
  (pane: PaneId | null) =>
  <S extends object>(search: S): S & PaneSearch => {
    const { pane: _closed, ...rest } = search as S & PaneSearch;
    return (pane === null ? rest : { ...rest, pane }) as S & PaneSearch;
  };
