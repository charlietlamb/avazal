import { ToastDetail } from "@avazal/ui/components/toast/toast-detail";
import { ToastText } from "@avazal/ui/components/toast/toast-text";
import { ToastTitle } from "@avazal/ui/components/toast/toast-title";

export function ToastLines({
  detail = "",
  title,
}: {
  readonly detail?: string;
  readonly title: string;
}) {
  return (
    <ToastText>
      <ToastTitle>{title}</ToastTitle>
      {detail === "" ? null : <ToastDetail>{detail}</ToastDetail>}
    </ToastText>
  );
}
