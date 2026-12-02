import type { FieldKind } from "@avazal/schema/tasks/tasks";
import type { ComponentType } from "react";
import { AgentEditor } from "@/components/tasks/cells/editors/agent-editor";
import { CheckboxEditor } from "@/components/tasks/cells/editors/checkbox-editor";
import { ChoiceEditor } from "@/components/tasks/cells/editors/choice-editor";
import { DateEditor } from "@/components/tasks/cells/editors/date-editor";
import type { EditorProps } from "@/components/tasks/cells/editors/editor-props";
import { PersonEditor } from "@/components/tasks/cells/editors/person-editor";

export const FIELD_EDITORS: Readonly<
  Record<FieldKind, ComponentType<EditorProps> | null>
> = {
  Choice: ChoiceEditor,
  Person: PersonEditor,
  Checkbox: CheckboxEditor,
  Date: DateEditor,
  Text: null,
  Number: null,
  Rating: null,
  Vote: null,
  Link: null,
  Contact: null,
  Ref: null,
  Agent: AgentEditor,
  Unknown: null,
};
