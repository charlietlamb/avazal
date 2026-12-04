import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  authSessionOptions,
  createOrganizationMutation,
} from "@/queries/auth-queries";

const NON_SLUG = /[^a-z0-9]+/g;
const EDGE_DASHES = /^-+|-+$/g;

const slugify = (name: string) =>
  name.toLowerCase().replace(NON_SLUG, "-").replace(EDGE_DASHES, "");

export function useCreateWorkspace() {
  const { data } = useSuspenseQuery(authSessionOptions());
  const navigate = useNavigate();
  const create = useMutation({
    ...createOrganizationMutation(),
    onSuccess: () => navigate({ to: "/log" }),
  });

  return {
    domain: data.user.email.split("@")[1] ?? "",
    create: (value: {
      readonly name: string;
      readonly joinByDomain: boolean;
    }) => create.mutateAsync({ ...value, slug: slugify(value.name) }),
  };
}
