import type { ChoiceGroup } from "@avazal/contracts/tasks/choice-group";
import { plainRichText } from "@avazal/schema/chat/messages/rich-text";
import type { TaskField } from "@avazal/schema/tasks/tasks";
import type {
  FieldChange,
  TodoActivityEntry,
} from "@avazal/schema/tasks/todo-activity";
import { fixtureTodoField } from "@/components/dev/chat/backends/fixture-fields";
import { atHour } from "@/components/dev/chat/fixtures/chat-fixture-board";
import { CHAT_FIXTURE_NOW } from "@/components/dev/chat/fixtures/chat-fixtures";

type Value = FieldChange["after"];

const ITEM = "Rec0CREDIT";

const GROUPS: Readonly<Record<string, ChoiceGroup>> = {
  OptNotStarted: "todo",
  OptInProgress: "doing",
  OptInReview: "doing",
  OptDone: "done",
};

export const CONTEXT_FIELD = fixtureTodoField(
  "00000000-0000-4000-8000-00000000c0de",
  { name: "Context", kind: "text", multi: false, options: [], showIn: "all" }
);

const BRIEF = "Pilot dashboard reads the reset interval from Stripe.";
const CONTEXT = [
  BRIEF,
  "Prepaid plans should read it from the plan instead.",
  "Backfill Lumen and Craz once it ships.",
].join("\n");

const text = (value: string): Value => ({
  _tag: "Text",
  rich: plainRichText(value),
});

export const CONTEXT_VALUES: Readonly<Record<string, Value>> = {
  [ITEM]: text(CONTEXT),
};

export const withAvazalStatus = (field: TaskField): TaskField =>
  field.type._tag === "Choice" && field.name === "Status"
    ? {
        ...field,
        role: "status",
        type: {
          ...field.type,
          variant: "status",
          options: field.type.options.map((option) => ({
            ...option,
            group: GROUPS[option.id] ?? null,
          })),
        },
      }
    : field;

const entry = (
  id: string,
  at: Date,
  name: string,
  before: Value,
  after: Value
): TodoActivityEntry => ({
  id: `00000000-0000-4000-8000-${id.padStart(12, "0")}`,
  at,
  actor: { name, image: null },
  fieldId: CONTEXT_FIELD.id,
  before,
  after,
});

export const FIXTURE_TODO_HISTORY: ReadonlyMap<
  string,
  readonly TodoActivityEntry[]
> = new Map([
  [
    ITEM,
    [
      entry(
        "a2",
        atHour(CHAT_FIXTURE_NOW, 0, 9, 45),
        "Charlie Lamb",
        text(BRIEF),
        text(CONTEXT)
      ),
      entry(
        "a1",
        atHour(CHAT_FIXTURE_NOW, -2, 17, 40),
        "Maya Chen",
        { _tag: "Empty" },
        text(BRIEF)
      ),
    ],
  ],
]);
