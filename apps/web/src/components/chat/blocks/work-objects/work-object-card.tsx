import type {
  MessageAuthor,
  WorkObject,
  WorkObjectAction,
} from "@avazal/schema/chat/messages/message";
import { cn } from "@avazal/ui/lib/utils";
import { slackDate } from "@/chat/slack-date";
import { ActionScopeProvider } from "@/components/chat/blocks/block-actions";
import { BlockButton } from "@/components/chat/blocks/block-button";
import { WorkObjectFieldValue } from "@/components/chat/blocks/work-objects/work-object-field-value";
import { WorkObjectIcon } from "@/components/chat/blocks/work-objects/work-object-icon";
import {
  LINK_TEXT,
  LINK_TITLE,
} from "@/components/chat/files/attachment-source";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

const keyedActions = (actions: readonly WorkObjectAction[]) => {
  const occurrences = new Map<string, number>();
  return actions.map((action) => {
    const identity = JSON.stringify([action.url, action.label]);
    const occurrence = occurrences.get(identity) ?? 0;
    occurrences.set(identity, occurrence + 1);
    return { action, key: `${identity}:${occurrence}` };
  });
};

export function WorkObjectCard({
  author,
  workObject,
}: {
  readonly author: MessageAuthor;
  readonly workObject: WorkObject;
}) {
  const { now } = useChatDirectory();
  const { updatedAt } = workObject;
  return (
    <div className="flex w-150 max-w-full flex-col gap-1.5">
      {workObject.source === null ? null : (
        <span className="text-ink-faint text-label leading-4.5">
          {workObject.source}
        </span>
      )}
      <div
        className="flex flex-col rounded-lg ring-1 ring-border ring-inset"
        data-testid="work-object-card"
      >
        <div className="flex gap-3 p-3">
          <WorkObjectIcon author={author} workObject={workObject} />
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <span className="flex min-w-0 flex-col gap-0.5">
              <a
                className={cn(LINK_TITLE, "truncate hover:underline")}
                href={workObject.url ?? undefined}
                rel="noreferrer"
                target="_blank"
                title={workObject.title}
              >
                {workObject.title}
              </a>
              {workObject.subtitle === null ? null : (
                <span className={cn(LINK_TEXT, "font-medium")}>
                  {workObject.subtitle}
                </span>
              )}
            </span>
            {workObject.fields.length === 0 ? null : (
              <dl className="grid grid-cols-2 gap-x-6 gap-y-3">
                {workObject.fields.map((field) => (
                  <div
                    className="flex min-w-0 flex-col items-start gap-1"
                    key={field.label}
                  >
                    <dt className={LINK_TEXT}>{field.label}</dt>
                    <dd className="min-w-0 max-w-full">
                      <WorkObjectFieldValue value={field.value} />
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        </div>
        {updatedAt === null && workObject.actions.length === 0 ? null : (
          <div className="flex items-center gap-3 border-border border-t px-3 py-2">
            {updatedAt === null ? null : (
              <time
                className={cn(LINK_TEXT, "min-w-0 flex-1 truncate")}
                dateTime={updatedAt.toISOString()}
              >
                As of{" "}
                {slackDate(
                  "{date_short_pretty} at {time}",
                  updatedAt,
                  now,
                  updatedAt.toISOString()
                )}
              </time>
            )}
            <ActionScopeProvider>
              <span className="ml-auto flex flex-wrap items-center justify-end gap-2">
                {keyedActions(workObject.actions).map(({ action, key }) => (
                  <BlockButton
                    button={{ ...action, action: null, confirm: null }}
                    id={key}
                    key={key}
                  />
                ))}
              </span>
            </ActionScopeProvider>
          </div>
        )}
      </div>
    </div>
  );
}
