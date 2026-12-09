export const dashboardPath = (page: string | null, org?: string) => {
  const params = new URLSearchParams();
  if (page !== null) {
    params.set("page", page);
  }
  if (org !== undefined) {
    params.set("org", org);
  }
  return params.size === 0 ? "/" : `/?${params}`;
};
