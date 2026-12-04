import { foreignKey, type PgColumn, text } from "drizzle-orm/pg-core";

export const organizationId = () => text("organization_id").notNull();

export const sameTenant = (
  name: string,
  columns: [PgColumn, ...PgColumn[]],
  foreignColumns: [PgColumn, ...PgColumn[]]
) => foreignKey({ name, columns, foreignColumns }).onDelete("cascade");
