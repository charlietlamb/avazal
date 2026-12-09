import { PgDialect } from "drizzle-orm/pg-core";
import { metricsBootstrap } from "../src/staff/metrics-bootstrap";

process.stdout.write(new PgDialect().sqlToQuery(metricsBootstrap()).sql);
