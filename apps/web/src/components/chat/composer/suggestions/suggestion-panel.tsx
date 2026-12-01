import { SuggestionMenu } from "@avazal/ui/components/suggestion-menu/suggestion-menu";
import { type ComponentProps, Fragment, type ReactNode } from "react";
import type { SuggestionGroup } from "@/chat/composer/mentions/suggestion-groups";

type Positioner = ComponentProps<typeof SuggestionMenu.Positioner>;

export const optionIdIn = (listId: string, index: number) =>
  `${listId}-${index}`;

export function SuggestionPanel<S extends { readonly kind: string }>({
  anchor,
  children,
  className,
  empty,
  groups,
  highlighted,
  id,
  itemClassName,
  keyOf,
  label,
  onChoose,
  onHighlight,
  row,
  side,
}: {
  readonly anchor: Positioner["anchor"];
  readonly children?: ReactNode;
  readonly className?: string;
  readonly empty: ReactNode;
  readonly groups: readonly SuggestionGroup<S>[];
  readonly highlighted: number;
  readonly id: string;
  readonly itemClassName?: string;
  readonly keyOf: (suggestion: S) => string;
  readonly label?: string;
  readonly onChoose: (suggestion: S) => void;
  readonly onHighlight: (index: number) => void;
  readonly row: (suggestion: S) => ReactNode;
  readonly side?: Positioner["side"];
}) {
  return (
    <SuggestionMenu.Positioner
      anchor={anchor}
      className={className}
      side={side}
    >
      {groups.length === 0 ? (
        <SuggestionMenu.Empty>{empty}</SuggestionMenu.Empty>
      ) : (
        <SuggestionMenu.List aria-label={label} id={id}>
          {groups.map((group, position) => (
            <Fragment key={group.kind}>
              {group.label === null ? (
                position > 0 && <SuggestionMenu.Separator />
              ) : (
                <SuggestionMenu.Label>{group.label}</SuggestionMenu.Label>
              )}
              {group.entries.map(({ index, suggestion }) => (
                <SuggestionMenu.Item
                  className={itemClassName}
                  highlighted={index === highlighted}
                  id={optionIdIn(id, index)}
                  key={keyOf(suggestion)}
                  onChoose={() => onChoose(suggestion)}
                  onHighlight={() => onHighlight(index)}
                >
                  {row(suggestion)}
                </SuggestionMenu.Item>
              ))}
            </Fragment>
          ))}
        </SuggestionMenu.List>
      )}
      {children}
    </SuggestionMenu.Positioner>
  );
}
