import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect } from "react";
import { permissionToast } from "@/errors/connect-copy";
import { presentToast } from "@/errors/show-error-toast";

export function usePermissionResult() {
  const { error } = useSearch({ from: "/_authed/settings/sending-health" });
  const navigate = useNavigate();
  useEffect(() => {
    if (error === undefined) {
      return;
    }
    presentToast(permissionToast(error, "postmaster"));
    navigate({ to: ".", search: {}, replace: true });
  }, [error, navigate]);
}
