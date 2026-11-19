import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { useRef, useState } from "react";
import { useComposerEngine } from "@/chat/composer/editor/use-composer-engine";
import { Composer } from "@/components/chat/composer/frame/composer";
import { ComposerProvider } from "@/components/chat/composer/frame/composer-provider";
import { useTasks } from "@/components/tasks/tasks-context";

const PLACEHOLDER = "Add a comment…";

export function TaskCommentComposer({
  onPost,
}: {
  readonly onPost: (
    content: RichText,
    clientMessageId: string,
    retry: boolean
  ) => Promise<unknown>;
}) {
  const { conversation } = useTasks();
  const revision = useRef(0);
  const attempted = useRef<{ id: string; revision: number } | null>(null);
  const [posting, setPosting] = useState(false);
  const composer = useComposerEngine({
    attach: false,
    conversation,
    label: PLACEHOLDER,
    mode: { kind: "new" },
    onChange: () => {
      revision.current += 1;
    },
    onSubmit: (submission): "held" => {
      if (!posting) {
        const sentRevision = revision.current;
        const prior = attempted.current;
        const retry = prior?.revision === sentRevision;
        const id = retry ? prior.id : crypto.randomUUID();
        attempted.current = { id, revision: sentRevision };
        setPosting(true);
        onPost(submission.content, id, retry)
          .then(
            () => {
              attempted.current = null;
              if (revision.current === sentRevision) {
                composer.reset();
              }
            },
            () => undefined
          )
          .finally(() => setPosting(false));
      }
      return "held";
    },
    placeholder: PLACEHOLDER,
    seed: null,
  });
  return (
    <ComposerProvider
      actions={composer.actions}
      meta={composer.meta}
      state={posting ? { ...composer.state, ready: false } : composer.state}
    >
      <Composer.Frame
        className="shrink-0 bg-panel px-3 pt-2 pb-4"
        data-design="todo-composer"
      >
        <Composer.Suggestions />
        <Composer.Card>
          <Composer.Body className="min-h-18 gap-1.5 px-2.5 py-2">
            <Composer.Input className="-mx-2 text-label leading-5" />
            <Composer.Toolbar className="gap-2 pl-0">
              <Composer.Emoji />
              <Composer.Spacer />
              <Composer.Submit />
            </Composer.Toolbar>
          </Composer.Body>
        </Composer.Card>
      </Composer.Frame>
    </ComposerProvider>
  );
}
