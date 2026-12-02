import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useTriggerCompose } from "@/triggers/use-trigger-compose";

export function useCreateTrigger(linked: string | undefined) {
  const compose = useTriggerCompose({ id: null, linked, values: null });
  const navigate = useNavigate();
  useEffect(() => {
    if (linked !== undefined) {
      navigate({
        replace: true,
        search: {},
        to: "/settings/triggers",
      });
    }
  }, [linked, navigate]);
  return compose;
}
