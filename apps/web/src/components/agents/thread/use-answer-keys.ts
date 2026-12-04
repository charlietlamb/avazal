import type { QuestionOption } from "@avazal/harnesses/schema/harness-event";
import { useKeymap } from "@avazal/ui/hooks/keyboard/use-keymap";
import { isTypingIn } from "@avazal/ui/lib/keyboard/key-chord";

const MAX_KEYS = 9;

export function useAnswerKeys(
  options: readonly QuestionOption[],
  enabled: boolean,
  answer: (option: QuestionOption) => void
) {
  useKeymap(
    Object.fromEntries(
      options.slice(0, MAX_KEYS).map((option, index) => [
        String(index + 1),
        () => {
          answer(option);
          return true;
        },
      ])
    ),
    {
      enabled,
      ignore: ({ target }) =>
        target instanceof HTMLElement && isTypingIn(target),
    }
  );
}
