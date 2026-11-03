import type { FieldValue, TaskField } from "@avazal/schema/tasks";
import type { ReactNode } from "react";

export interface EditorProps {
  readonly field: TaskField;
  readonly save: (value: FieldValue) => void;
  readonly value: FieldValue;
  readonly view: ReactNode;
}
