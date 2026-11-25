import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { useState } from "react";
import {
  startingAgent,
  useComposerAgentContext,
} from "@/components/chat/composer/agent/composer-agent-context";
import { useComposer } from "@/components/chat/composer/frame/composer-context";
import { ComposerEmojiIcon } from "@/components/chat/composer/frame/composer-icons";
import { ComposerTool } from "@/components/chat/composer/toolbar/composer-tool";
import {
  EmojiPicker,
  PICKER_SURFACE,
  pickerIntent,
  preloadPickerWhenIdle,
} from "@/components/chat/emoji/emoji-picker";

export function ComposerEmoji() {
  const { actions, meta } = useComposer();
  const agent = useComposerAgentContext();
  const [{ open, generation }, setState] = useState({
    open: false,
    generation: 0,
  });
  const setOpen = (next: boolean) =>
    setState((state) => ({
      open: next,
      generation: state.generation + Number(next && !state.open),
    }));
  if (startingAgent(agent)) {
    return null;
  }
  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger
        {...pickerIntent}
        ref={preloadPickerWhenIdle}
        render={<ComposerTool aria-label="Emoji" />}
      >
        <ComposerEmojiIcon />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className={PICKER_SURFACE}
        finalFocus={meta.editor.ref}
        side="top"
      >
        <EmojiPicker
          key={generation}
          onPick={(name) => {
            actions.insertEmoji(name);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
