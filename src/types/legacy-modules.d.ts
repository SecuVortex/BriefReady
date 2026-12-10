declare module "../../engine.js" {
  export interface EngineItem {
    id: string;
    slot: string;
    label: "confirmed" | "unclear" | "excluded" | "superseded" | "resolved";
    quote: string;
    value?: string;
    note?: string;
    start: number;
    end: number;
    verified: boolean;
    ai?: boolean;
    cat?: string;
  }

  export interface EngineMissing {
    id: string;
    slot: string;
  }

  export interface EngineAnalysisResult {
    text: string;
    kind: string;
    messageDate?: string;
    thread: { isThread: boolean; client?: string; messages: number };
    items: EngineItem[];
    missing: EngineMissing[];
    dropped?: number;
    ai?: { added: number; blocked: number };
  }

  const BriefReady: {
    explainMissing(res: EngineAnalysisResult, state?: Record<string, string>): unknown[];
    SLOT_NAME: Record<string, string>;
    analyze(text: string, opts?: { messageDate?: string; extraVague?: unknown[] }): EngineAnalysisResult;
    completeness(res: EngineAnalysisResult, state?: Record<string, string>): number;
    confidence(res: EngineAnalysisResult): { low: boolean; reasons: string[] };
    brief(res: EngineAnalysisResult, state?: Record<string, string>): string;
    questions(res: EngineAnalysisResult, state?: Record<string, string>, lang?: string): string[];
    mergeAI(res: EngineAnalysisResult, items: Array<{ slot: string; label: string; quote: string; value?: string }>): void;
    verify(
      res: EngineAnalysisResult,
      item: Pick<EngineItem, "quote" | "start" | "end"> & Partial<EngineItem>,
    ): boolean;
    labelOf(it: EngineItem, state?: Record<string, string>): string;
  };
  export default BriefReady;
}

declare module "../../evalset.js" {
  export interface EvalCase {
    t: string;
    kind?: string;
    [key: string]: unknown;
  }

  export interface EvalMetric {
    name: string;
    target: number;
    value: number;
    unit: string;
    lower?: boolean;
  }

  const BriefEval: {
    CASES: EvalCase[];
    HELDOUT: EvalCase[];
    SETC: EvalCase[];
    FROZEN_B: Record<string, number | string>;
    evaluate(
      engine: unknown,
      date: string,
      cases: EvalCase[],
    ): { metrics: EvalMetric[]; rows: Array<Record<string, unknown>> };
  };
  export default BriefEval;
}
