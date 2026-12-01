import type {
  ReportRoute,
  TriggerWhen,
} from "@avazal/schema/ambient/triggers/trigger";
import type { FilterField } from "@avazal/ui/lib/table-toolbar/filter-field";
import { clockLabel, daysLabel } from "@/triggers/schedule-days";
import { type RouteNames, routeLabel } from "@/triggers/trigger-routes";
import { clauseLabel, clausesOf } from "@/triggers/trigger-sentence";

export interface RulePart {
  readonly strong: boolean;
  readonly text: string;
}

const plain = (text: string): RulePart => ({ strong: false, text });
const strong = (text: string): RulePart => ({ strong: true, text });

const CONNECTOR: Readonly<Record<string, string>> = {
  about: " about ",
  from: " from ",
  where: " in ",
  item: " about an open item in ",
};

const VOWEL_START = /^[aeiou]/;

const kindParts = (fieldId: string | undefined, label: string) => {
  const noun = label.toLowerCase();
  return fieldId === "priority"
    ? [plain("When a message is "), strong(noun)]
    : [
        plain(VOWEL_START.test(noun) ? "When an " : "When a "),
        strong(noun),
        plain(" is posted"),
      ];
};

const whenParts = (
  when: TriggerWhen,
  fields: ReadonlyMap<string, FilterField>
): readonly RulePart[] => {
  if (when._tag === "Schedule") {
    const place = fields.get("where");
    const reads = when.reads.map(
      (id) => `#${place?.valueLabel(id) ?? "channel"}`
    );
    return [
      strong(daysLabel(when.days)),
      plain(" at "),
      strong(clockLabel(when.at)),
      ...(reads.length === 0
        ? []
        : [plain(", reads "), strong(reads.join(", "))]),
    ];
  }
  const clauses = clausesOf(when.conditions);
  const kind = clauses.find(({ key }) => CONNECTOR[key] === undefined);
  return [
    ...(kind === undefined
      ? [plain("When a message arrives")]
      : kindParts(kind.filters[0]?.fieldId, clauseLabel(kind, fields))),
    ...clauses.flatMap((clause) => {
      const connector = CONNECTOR[clause.key];
      return connector === undefined
        ? []
        : [plain(connector), strong(clauseLabel(clause, fields))];
    }),
  ];
};

const lowerFirst = (text: string) =>
  text.charAt(0).toLowerCase() + text.slice(1);

export const ruleParts = ({
  agent,
  fields,
  names,
  routes,
  when,
}: {
  readonly agent: string;
  readonly fields: ReadonlyMap<string, FilterField>;
  readonly names: RouteNames;
  readonly routes: readonly ReportRoute[];
  readonly when: TriggerWhen;
}): readonly RulePart[] => {
  const outcome =
    routes.length === 0
      ? "runs"
      : routes
          .map((route) => lowerFirst(routeLabel(route, names)))
          .join(" and ");
  return [...whenParts(when, fields), plain(`, ${agent} ${outcome}`)];
};
