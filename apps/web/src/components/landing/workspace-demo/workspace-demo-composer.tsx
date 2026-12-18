import { InlineRef } from "@avazal/ui/components/inline-ref/inline-ref";
import { COMPOSER_CARD } from "@avazal/ui/lib/styles/composer-card-styles";
import { cn } from "@avazal/ui/lib/utils";
import {
  AtIcon,
  PlusIcon,
  SmileyIcon,
  TextAaIcon,
} from "@phosphor-icons/react";
import { ComposerBody } from "@/components/chat/composer/frame/composer-body";
import { ComposerFooter } from "@/components/chat/composer/frame/composer-footer";
import { ComposerTool } from "@/components/chat/composer/toolbar/composer-tool";
import { ComposerToolbar } from "@/components/chat/composer/toolbar/composer-toolbar";
import { SendButton } from "@/components/chat/composer/toolbar/send-button";
import { type DemoPerson, YOU } from "@/components/landing/demo/demo-people";
import { useDemoTyping } from "@/components/landing/workspace-demo/use-demo-typing";

export function WorkspaceDemoComposer({
  label,
  draft,
  running,
}: {
  readonly label: string;
  readonly draft?: { readonly mention: DemoPerson; readonly text: string };
  readonly running: boolean;
}) {
  const mention = draft ? `@${draft.mention.name}` : "";
  const text = useDemoTyping(
    draft ? `${mention} ${draft.text}` : "",
    running,
    49
  );
  return (
    <div className="mx-3 mb-3">
      <div className={COMPOSER_CARD}>
        <ComposerBody>
          <p
            className={cn(
              "px-1 text-message",
              draft ? "text-ink-body" : "text-ink-subtle"
            )}
          >
            {draft ? (
              <>
                {text.length > 0 && (
                  <InlineRef
                    tone={draft.mention.id === YOU.id ? "attention" : "mention"}
                  >
                    {text.slice(0, mention.length)}
                  </InlineRef>
                )}
                {text.slice(mention.length)}
                <span className="ml-px inline-block h-[1em] w-px bg-ink align-text-bottom" />
              </>
            ) : (
              label
            )}
          </p>
          <ComposerFooter>
            <ComposerToolbar className="mr-auto">
              <ComposerTool aria-label="Add attachment" variant="attach">
                <PlusIcon />
              </ComposerTool>
              <ComposerTool aria-label="Formatting">
                <TextAaIcon />
              </ComposerTool>
              <ComposerTool aria-label="Emoji">
                <SmileyIcon />
              </ComposerTool>
              <ComposerTool aria-label="Mention someone">
                <AtIcon />
              </ComposerTool>
            </ComposerToolbar>
            <SendButton
              keys="mod+enter"
              label="Send"
              onSubmit={() => undefined}
              ready={text.length > 0}
            />
          </ComposerFooter>
        </ComposerBody>
      </div>
    </div>
  );
}
