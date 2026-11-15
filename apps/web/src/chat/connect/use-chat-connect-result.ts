import { useEffect } from "react";
import { CONNECTABLE, PROVIDER_LABEL } from "@/chat/connect/provider-display";
import { chatConnectToast } from "@/errors/connect-copy";
import { presentToast, startChatConnect } from "@/errors/show-error-toast";

export function useChatConnectResult(
  error: string | undefined,
  clear: () => void,
  callbackPath?: string
) {
  useEffect(() => {
    if (error === undefined) {
      return;
    }
    presentToast(chatConnectToast(error, PROVIDER_LABEL[CONNECTABLE]), () =>
      startChatConnect(CONNECTABLE, callbackPath)
    );
    clear();
  }, [callbackPath, clear, error]);
}
