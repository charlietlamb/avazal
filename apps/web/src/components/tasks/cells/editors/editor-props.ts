import type { FieldValue, TaskField } from "@avazal/schema/tasks/tasks";
import type { ReactNode } from "react";

export interface EditorProps {
  readonly cell?: string;
  readonly design: string | undefined;
  readonly field: TaskField;
  readonly label?: string;
  readonly lane: string;
  readonly opened?: boolean;
  readonly save: (value: FieldValue) => void;
  readonly value: FieldValue;
  readonly view: ReactNode;
}
