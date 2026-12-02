import { useTasks } from "@/components/tasks/tasks-context";
import {
  choiceUnavailable,
  type TodoFieldChoice,
} from "@/tasks/fields/todo-fields";

export function useChoiceUnavailable() {
  const { source } = useTasks("source");
  return (choice: TodoFieldChoice) => choiceUnavailable(choice, source.fields);
}
