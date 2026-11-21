import type { ChatData } from "@/chat/data/chat-data";
import { EditComposer } from "@/components/chat/composer/variants/edit-composer";
import { EditComposerProvider } from "@/components/chat/composer/variants/edit-composer-provider";
import { EDITING_CONTENT } from "@/components/dev/chat/scenes/chat-composer-scenes";

const IGNORE = () => undefined;

export function EditingPreview({ data }: { readonly data: ChatData }) {
  const page = data.messages.data;
  const message = page?.messages.at(-1);
  if (page === null || message === undefined) {
    return null;
  }
  return (
    <div className="fixed bottom-24 left-1/2 z-40 w-150 max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-lg bg-panel p-3 shadow-menu">
      <EditComposerProvider
        conversation={page.conversation}
        initial={EDITING_CONTENT}
        label="Edit message"
        messageId={message.id}
        onCancel={IGNORE}
        onSave={IGNORE}
        placeholder="Message"
      >
        <EditComposer />
      </EditComposerProvider>
    </div>
  );
}
