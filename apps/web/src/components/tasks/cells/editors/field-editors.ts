import type { FieldKind } from "@avazal/schema/tasks/tasks";
import type { ComponentType } from "react";
import { CheckboxEditor } from "@/components/tasks/cells/editors/checkbox-editor";
import { ChoiceEditor } from "@/components/tasks/cells/editors/choice-editor";
import { DateEditor } from "@/components/tasks/cells/editors/date-editor";
import type { EditorProps } from "@/components/tasks/cells/editors/editor-props";
import { PersonEditor } from "@/components/tasks/cells/editors/person-editor";

export const FIELD_EDITORS: Partial<
  Record<FieldKind, ComponentType<EditorProps>>
> = {
  Choice: ChoiceEditor,
  Person: PersonEditor,
  Checkbox: CheckboxEditor,
  Date: DateEditor,
};
