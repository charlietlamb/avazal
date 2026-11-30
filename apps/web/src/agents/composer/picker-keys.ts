import { isMac } from "@avazal/ui/lib/keyboard/platform";
import type { KeyboardEvent } from "react";
import {
  type AgentIntent,
  composerKey,
  type KeyIntent,
} from "@/chat/composer/editor/composer-keys";
import type { AgentBinding } from "@/chat/composer/editor/use-composer-engine";

const isPickerIntent = (intent: KeyIntent): intent is AgentIntent =>
  intent.kind === "agent" ||
  intent.kind === "targets" ||
  intent.kind === "pick";

export const pickerKeyDown =
  (binding: AgentBinding, onSend: () => void) =>
  (event: KeyboardEvent<HTMLElement>) => {
    const intent = composerKey(event, {
      agent: binding.keys,
      attachable: false,
      blank: false,
      cancellable: false,
      codeEnd: false,
      codeStart: false,
      inCode: false,
      inList: false,
      itemStart: false,
      mac: isMac(),
      open: false,
      suggesting: false,
      withEditLast: false,
    });
    if (intent === null || event.nativeEvent.isComposing) {
      return;
    }
    if (intent.kind === "send") {
      event.preventDefault();
      onSend();
    } else if (isPickerIntent(intent)) {
      event.preventDefault();
      event.stopPropagation();
      binding.run(intent);
    }
  };
