import { timelineLabelToWeeks } from "./india-pricing";

export interface PlanChoice {
  budgetInr: number | null;
  paymentRail: string | null;
  timelineLabel: string | null;
  includeGst: boolean | null;
}

/**
 * Reads the answer of the dashboard form ("Apply Choices & Recalculate Plan"
 * or "Update Estimate & Scope") so the plan can be recomputed without the model.
 */
export function parsePlanChoice(text: string): PlanChoice | null {
  const raw = String(text || "");
  if (!/update my plan|set budget/i.test(raw)) return null;

  const budgetMatch = raw.match(/budget[^\d₹]{0,24}(?:₹|rs\.?|inr)?\s*([\d,]{3,})/i);
  const timelineMatch = raw.match(/timeline:\s*([^,;]+)/i);
  const railMatch = raw.match(/payment (?:rail|preference):?\s*([^,;]+)/i);
  const gstMatch = raw.match(/include gst:\s*(true|false)/i);

  const budget = budgetMatch ? Number(budgetMatch[1].replace(/,/g, "")) : NaN;
  const budgetInr = Number.isFinite(budget) && budget >= 3000 ? Math.round(budget) : null;
  const timelineLabel = timelineMatch && timelineLabelToWeeks(timelineMatch[1]) ? timelineMatch[1].trim() : null;

  if (budgetInr === null && timelineLabel === null) return null;

  return {
    budgetInr,
    paymentRail: railMatch ? railMatch[1].trim() : null,
    timelineLabel,
    includeGst: gstMatch ? gstMatch[1].toLowerCase() === "true" : null,
  };
}

/**
 * One readiness number for the dashboard, the saved project row and exports.
 * The dashboard payload wins; the verified analysis is the fallback.
 */
export function resolveReadiness(
  blueprintReadiness: number | null | undefined,
  analysisCompleteness: number | null | undefined,
): number | null {
  if (typeof blueprintReadiness === "number" && Number.isFinite(blueprintReadiness)) {
    return Math.max(0, Math.min(100, Math.round(blueprintReadiness)));
  }
  if (typeof analysisCompleteness === "number" && Number.isFinite(analysisCompleteness)) {
    return Math.max(0, Math.min(100, Math.round(analysisCompleteness)));
  }
  return null;
}
