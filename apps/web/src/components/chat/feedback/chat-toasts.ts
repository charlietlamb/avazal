import { toast } from "@avazal/ui/components/toast/show-toast";
import { copyText } from "@avazal/ui/lib/text/copy-text";
import { failureReason } from "@/chat/composer/sending/send-failure";

export type ChatFailureReport = "inline" | "toast";

export const failureNotice =
  (service: string) => (id: string, title: string, error: unknown) =>
    toast.error({ id, title, detail: failureReason(error, service) });

export const copyWithNotice = (
  id: string,
  title: string,
  text: string
): Promise<void> =>
  copyText(text).then(
    () => toast.success({ id, title }),
    (error: unknown) => {
      console.error("Copy failed", error);
      toast.error({
        action: {
          label: "Retry",
          run: () => {
            copyWithNotice(id, title, text);
          },
        },
        id,
        title: "Couldn't copy",
      });
    }
  );
