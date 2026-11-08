import type { ChatData } from "@/chat/data/chat-data";
import { EditComposer } from "@/components/chat/composer/variants/edit-composer";
import { EDITING_CONTENT } from "@/components/dev/chat/scenes/chat-composer-scenes";
import { pending } from "@/components/dev/settle";

const IGNORE = () => undefined;

export function EditingPreview({ data }: { readonly data: ChatData }) {
  const page = data.messages.data;
  const message = page?.messages.at(-1);
  if (page === null || message === undefined) {
    return null;
  }
  return (
    <div className="fixed bottom-24 left-1/2 z-40 w-150 max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-lg bg-panel p-3 shadow-menu">
      <EditComposer
        conversation={page.conversation}
        initial={EDITING_CONTENT}
        messageId={message.id}
        onDone={IGNORE}
        onSave={pending}
      />
    </div>
  );
}
