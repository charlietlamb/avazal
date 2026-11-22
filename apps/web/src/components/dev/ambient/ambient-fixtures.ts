import { Probability } from "@avazal/schema/ai/probability";
import type { LabelView } from "@avazal/schema/ambient/api";

const AT = Date.parse("2026-11-22T09:00:00Z");
const p = Probability.make;

const label = (
  minutes: number,
  fields: Omit<LabelView, "createdAt" | "policyVersion">
): LabelView => ({
  ...fields,
  policyVersion: 1,
  createdAt: new Date(AT - minutes * 60_000),
});

export const FIXTURE_LABELS: readonly LabelView[] = [
  label(3, {
    message: { source: "mail", id: "18f2c0a9b7e1d4c9" },
    type: "other",
    typeP: p(0.64),
    incidentP: p(0),
    asksActionP: p(0.12),
    source: "jev",
    model: "jev-1.13.0",
  }),
  label(9, {
    message: { source: "chat", id: "chcv_support:1732264080.000700" },
    type: "other",
    typeP: p(0),
    source: "fallback",
  }),
  label(18, {
    message: { source: "chat", id: "chcv_general:1732264620.003300" },
    type: "other",
    typeP: p(1),
    source: "rule",
  }),
  label(24, {
    message: { source: "chat", id: "chcv_product:1732264980.001900" },
    type: "feature_request",
    typeP: p(0.71),
    incidentP: p(0),
    asksActionP: p(0.58),
    source: "jev",
    model: "jev-1.13.0",
  }),
  label(31, {
    message: { source: "mail", id: "18f2c0a9b7e1d4c3" },
    type: "request",
    typeP: p(0.79),
    incidentP: p(0.01),
    asksActionP: p(0.95),
    source: "jev",
    model: "jev-1.13.0",
  }),
  label(37, {
    message: { source: "chat", id: "chcv_eng:1732265820.000200" },
    type: "question",
    typeP: p(0.88),
    incidentP: p(0.02),
    asksActionP: p(0.91),
    source: "jev",
    model: "jev-1.13.0",
  }),
  label(42, {
    message: { source: "chat", id: "chcv_support:1732266120.004100" },
    type: "bug",
    typeP: p(0.93),
    incidentP: p(0.81),
    asksActionP: p(0.74),
    source: "jev",
    model: "jev-1.13.0",
  }),
];
