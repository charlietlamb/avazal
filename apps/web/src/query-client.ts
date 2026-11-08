import { chatErrorRule } from "@/chat/chat-error-rule";
import { presentToast, toastAppError } from "@/errors/show-error-toast";
import { makeQueryClient } from "@/lib/network/make-query-client";

export const queryClient = makeQueryClient({
  rules: [chatErrorRule],
  toasts: { appError: toastAppError, present: presentToast },
});
