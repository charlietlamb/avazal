import { Option } from "effect";
import { read, render } from "../../sources/generic/json-path";
import type { JsonPath } from "../../sources/generic/mapping";
import type { Addressing } from "./ask-cue";

export interface CueEvent {
  readonly actor?: string;
  readonly data: Readonly<Record<string, unknown>>;
  readonly id: string;
  readonly occurredAt: Date;
  readonly sourceKind?: string;
  readonly subject: string;
  readonly text?: string;
  readonly title?: string;
  readonly type: string;
}

const keysAt = (
  event: CueEvent,
  { path, template }: { readonly path: JsonPath; readonly template: string }
) =>
  Option.match(read(path, { item: event, root: event }), {
    onNone: () => [],
    onSome: (found) => (Array.isArray(found) ? found : [found]),
  }).flatMap((item) => Option.toArray(render(template, { item, root: event })));

export const addresseesOf = (
  event: CueEvent,
  addressing: Addressing,
  rootAuthor: Option.Option<string>
): readonly string[] => {
  switch (addressing._tag) {
    case "RootAuthor":
      return Option.toArray(rootAuthor);
    default:
      return keysAt(event, addressing);
  }
};
