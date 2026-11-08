export const pluralForm = (
  count: number,
  singular: string,
  plural = `${singular}s`
) => (count === 1 ? singular : plural);

export const plural = (count: number, singular: string, many?: string) =>
  `${count} ${pluralForm(count, singular, many)}`;
