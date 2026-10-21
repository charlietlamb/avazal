import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect } from "react";
import { connectToast, permissionToast } from "@/errors/connect-copy";
import { presentToast, startGmailConnect } from "@/errors/show-error-toast";

export function useConnectResult() {
  const { capability, error } = useSearch({
    from: "/_authed/settings/mailboxes",
  });
  const navigate = useNavigate();
  useEffect(() => {
    if (error === undefined) {
      return;
    }
    presentToast(
      capability ? permissionToast(error, capability) : connectToast(error),
      startGmailConnect
    );
    navigate({ to: ".", search: {}, replace: true });
  }, [capability, error, navigate]);
}
