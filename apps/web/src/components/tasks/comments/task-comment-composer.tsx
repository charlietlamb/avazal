import type { Conversation } from "@avazal/schema/chat/chat";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import type { TaskCommentAttempt } from "@avazal/schema/tasks/comments";
import { cn } from "@avazal/ui/lib/utils";
import { useRef, useState } from "react";
import { useComposerEngine } from "@/chat/composer/editor/use-composer-engine";
import { Composer } from "@/components/chat/composer/frame/composer";
import { ComposerProvider } from "@/components/chat/composer/frame/composer-provider";
import type { TaskCommentOutcome } from "@/tasks/api/task-comment-mutations";

const PLACEHOLDER = "Add a comment…";

export function TaskCommentComposer({
  className = "bg-panel px-3 pb-4",
  conversation,
  disabled = false,
  onPost,
}: {
  readonly className?: string;
  readonly conversation: Conversation;
  readonly disabled?: boolean;
  readonly onPost: (
    content: RichText,
    attempt: TaskCommentAttempt
  ) => Promise<TaskCommentOutcome>;
}) {
  const revision = useRef(0);
  const attempted = useRef<{
    draft: Omit<TaskCommentAttempt, "retry">;
    outcome: Exclude<TaskCommentOutcome, "sent">;
    revision: number;
  } | null>(null);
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
      if (!(disabled || posting)) {
        const sentRevision = revision.current;
        const prior =
          attempted.current?.revision === sentRevision
            ? attempted.current
            : null;
        const draft = prior?.draft ?? {
          clientMessageId: crypto.randomUUID(),
          firstAttemptAt: new Date(),
        };
        setPosting(true);
        onPost(submission.content, {
          ...draft,
          retry: prior?.outcome === "unknown",
        })
          .then((outcome) => {
            if (outcome !== "sent") {
              attempted.current = { draft, outcome, revision: sentRevision };
              return;
            }
            attempted.current = null;
            if (revision.current === sentRevision) {
              composer.reset();
            }
          })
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
      state={
        disabled || posting
          ? { ...composer.state, ready: false }
          : composer.state
      }
    >
      <Composer.Frame
        className={cn("shrink-0", className)}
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
