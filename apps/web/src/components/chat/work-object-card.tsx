import type { WorkObject } from "@avazal/schema/chat-message";
import { cn } from "@avazal/ui/lib/utils";
import {
  AttachmentSource,
  LINK_CARD,
  LINK_TEXT,
  LINK_TITLE,
} from "@/components/chat/attachment-source";
import { ActionScopeProvider } from "@/components/chat/block-actions";
import { BlockButton } from "@/components/chat/block-button";
import { WorkObjectFieldValue } from "@/components/chat/work-object-field-value";

export function WorkObjectCard({
  workObject,
}: {
  readonly workObject: WorkObject;
}) {
  return (
    <div
      className={cn(LINK_CARD, "w-150 gap-2.5")}
      data-testid="work-object-card"
    >
      <span className="flex min-w-0 flex-col gap-1">
        {workObject.source === null ? null : (
          <AttachmentSource
            iconUrl={null}
            label={workObject.source}
            linkUrl={workObject.url ?? undefined}
          />
        )}
        <a
          className={cn(LINK_TITLE, "min-w-0 hover:underline")}
          href={workObject.url ?? undefined}
          rel="noreferrer"
          target="_blank"
        >
          {workObject.title}
        </a>
        {workObject.subtitle === null ? null : (
          <span className={LINK_TEXT}>{workObject.subtitle}</span>
        )}
      </span>
      {workObject.fields.length === 0 ? null : (
        <dl className="flex flex-wrap gap-x-6 gap-y-2.5">
          {workObject.fields.map((field) => (
            <div
              className="flex min-w-0 max-w-full flex-col gap-1"
              key={field.label}
            >
              <dt className={LINK_TEXT}>{field.label}</dt>
              <dd className="min-w-0">
                <WorkObjectFieldValue field={field} />
              </dd>
            </div>
          ))}
        </dl>
      )}
      {workObject.actions.length === 0 ? null : (
        <ActionScopeProvider>
          <span className="flex flex-wrap items-center gap-2">
            {workObject.actions.map((action, index) => (
              <BlockButton
                button={{ ...action, action: null, confirm: null }}
                id={`work-object:${index}`}
                key={`${action.label}:${index}`}
              />
            ))}
          </span>
        </ActionScopeProvider>
      )}
    </div>
  );
}
