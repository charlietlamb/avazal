import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect } from "react";
import { connectToast } from "@/errors/connect-copy";
import { presentToast, startGmailConnect } from "@/errors/show-error-toast";

export function useConnectResult() {
  const { error } = useSearch({ from: "/_authed/settings/mailboxes" });
  const navigate = useNavigate();
  useEffect(() => {
    if (error === undefined) {
      return;
    }
    presentToast(connectToast(error), startGmailConnect);
    navigate({ to: ".", search: {}, replace: true });
  }, [error, navigate]);
}
