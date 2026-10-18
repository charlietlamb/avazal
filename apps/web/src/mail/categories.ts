import type { Category } from "@avazal/schema/mail";

export const CATEGORIES: Record<
  Category,
  { readonly label: string; readonly dot: string }
> = {
  investors: { label: "Investors", dot: "bg-category-investors" },
  customers: { label: "Customers", dot: "bg-category-customers" },
  intros: { label: "Intros", dot: "bg-category-intros" },
  updates: { label: "Updates", dot: "bg-category-updates" },
};
