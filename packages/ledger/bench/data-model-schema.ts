export const dataModelSchema = () =>
  Bun.file(new URL("./data-model-schema.sql", import.meta.url)).text();

export const linkKey = (from: string, to: string, rel: string) =>
  `substring(sha256(convert_to(jsonb_build_array(${from}, ${to}, ${rel})::text, 'UTF8')) from 1 for 16)`;

export const relClass = (rel: string) =>
  `CASE WHEN ${rel} = 'mentions' THEN 'context' WHEN ${rel} IN ('contains', 'ships') THEN 'shared' ELSE 'cluster' END`;

export const bridge = (relClassSql: string, tier: string) =>
  `(${relClassSql} <> 'context' AND ${tier} IN ('verified', 'asserted', 'extracted', 'confirmed'))`;
