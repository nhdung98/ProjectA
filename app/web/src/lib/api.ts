/** The prediction service (app/api.py). Everything returned here comes from the exported model. */
import { useEffect, useState } from "react";
import type { Subtype } from "./subtypes";
import type { Validation } from "./validate";

export interface Reliability {
  precision: number | null;
  recall: number | null;
  correct: number;
  predicted: number;
  actual: number;
  confusedWith: Subtype | null;
  confusedCount: number;
}

export interface SampleResult {
  name: string;
  label: Subtype;
  labelName: string;
  inTrainingCohort: boolean;
  matchedBy: string[];
  trainingSample: string | null;
  reliability: Reliability;
  cautions: string[];
}

export interface PredictResponse {
  banner: string;
  pipeline?: string;
  commit?: string;
  validation: Validation;
  samples: SampleResult[];
}

export interface ModelInfo {
  banner: string;
  card: {
    pipeline: string;
    name: string;
    trained_on: number;
    selected_params: Record<string, unknown>;
    tuning_inner_macro_f1: number;
    reported_performance: { meta_select_macro_f1: number; sd: number; note: string } | null;
    input: string;
    calibration: string;
    packages: Record<string, string>;
    git_commit: string;
    config_sha256: string;
  };
  predictionsSource: { ref: string; commit: string; path: string };
}

export const SERVICE_DOWN = "The prediction service did not answer. From the repository root, run: .venv/bin/python -m uvicorn app.api:app --port 8000";

export async function requestPrediction(file: Blob, name: string): Promise<PredictResponse> {
  const form = new FormData();
  form.append("file", file, name);
  const response = await fetch("/api/predict", { method: "POST", body: form }).catch(() => null);
  // 422 is a normal answer: the file failed the checks and the body says why.
  const body = response && (response.ok || response.status === 422) ? await response.json().catch(() => null) : null;
  if (!body?.validation) throw new Error(SERVICE_DOWN);
  return body as PredictResponse;
}

export async function fetchExample(): Promise<Blob> {
  const response = await fetch("/api/example").catch(() => null);
  if (!response?.ok) throw new Error(SERVICE_DOWN);
  return response.blob();
}

export interface PipelineScore {
  id: string;
  name: string;
  role: string;
  macroF1: number;
  perRepeat: number[];
  sd: number;
}

export interface Comparison {
  from: string;
  to: string;
  change: string;
  rope: number;
  meanDifference: number;
  worse: number;
  equivalent: number;
  better: number;
  region: "worse" | "equivalent" | "better";
  decided: boolean;
}

export interface Confusion {
  matrix: number[][];
  perClass: Record<Subtype, { precision: number; recall: number; support: number; low?: number; high?: number }>;
}

export type RepeatChoice = "1" | "2" | "3" | "all";

export interface Results {
  labels: Subtype[];
  reviewed: boolean;
  loadedPipeline: string;
  metaSelect: { mean: number; sd: number; frequency: Record<string, number>; outerFolds: number };
  pipelines: PipelineScore[];
  rope: number;
  ropeSensitivity: number;
  decisionProbability: number;
  selection: { rope: number; top: string; chosen: string; group: string[] }[];
  comparisons: Comparison[];
  recall: Record<Subtype, { min: number; max: number; lowestIn: number; pipelines: number; support: number }>;
  confusion: Record<string, Record<RepeatChoice, Confusion>>;
  /** Input gene rows the loaded model's selection step keeps. Null if it selects none. */
  genesRead: { rows: number[]; examples: string[] } | null;
}

/** {pipeline: {sample ID: predicted subtype in repeats 1, 2 and 3}} */
export type Predictions = Record<string, Record<string, Subtype[]>>;

export type ApiState<T> = { status: "loading" } | { status: "ready"; data: T } | { status: "down" };

// One request per path for the whole visit; the files behind them do not change while the server runs.
const cache = new Map<string, Promise<unknown>>();

function load<T>(path: string): Promise<T> {
  let request = cache.get(path);
  if (!request) {
    request = fetch(path).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${path} ${r.status}`))));
    request.catch(() => cache.delete(path)); // let a later visit try again
    cache.set(path, request);
  }
  return request as Promise<T>;
}

function useApi<T>(path: string): ApiState<T> {
  const [state, setState] = useState<ApiState<T>>({ status: "loading" });
  useEffect(() => {
    load<T>(path)
      .then((data) => setState({ status: "ready", data }))
      .catch(() => setState({ status: "down" }));
  }, [path]);
  return state;
}

export const useModelInfo = () => useApi<ModelInfo>("/api/model");
export const useResults = () => useApi<Results>("/api/results");
export const usePredictions = () => useApi<Predictions>("/api/predictions");
