import { PgDialect } from "drizzle-orm/pg-core";
import { metricsBootstrap } from "../src/staff/metrics-bootstrap";

const runtimeRole = process.argv[2];
if (!runtimeRole) {
  throw new Error("Pass the DATABASE_URL login role as the first argument");
}

process.stdout.write(
  new PgDialect().sqlToQuery(metricsBootstrap(runtimeRole)).sql
);
