import { focusManager } from "@tanstack/react-query";
import { chatErrorRule } from "@/chat/chat-error-rule";
import { presentToast, toastAppError } from "@/errors/show-error-toast";
import {
  subscribeUserPresence,
  userPresent,
} from "@/lib/desktop/user-presence";
import { makeQueryClient } from "@/lib/network/make-query-client";

focusManager.setEventListener((setFocused) =>
  typeof window === "undefined"
    ? undefined
    : subscribeUserPresence(() => setFocused(userPresent()))
);

export const queryClient = makeQueryClient({
  rules: [chatErrorRule],
  toasts: { appError: toastAppError, present: presentToast },
});
