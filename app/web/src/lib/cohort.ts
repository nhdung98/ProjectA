import { useEffect, useState } from "react";
import type { Subtype } from "./subtypes";

export type LayoutKey = "pca" | "tsne";

export interface CohortPoint {
  id: string;
  subtype: Subtype;
  pca: [number, number, number];
  tsne: [number, number, number];
  /** Outer test fold (1 to 5) of this patient in repeats 1, 2 and 3. */
  folds: [number, number, number];
}

export interface Cohort {
  meta: {
    n_patients: number;
    n_genes_used: number;
    source: string;
    method: string;
    note: string;
    layouts: Record<LayoutKey, { label: string; note: string; explained_variance?: number[] }>;
    cv: { outer_folds: number; repeats: number; inner_folds: number; source: string };
  };
  subtypes: { code: Subtype; name: string; count: number }[];
  points: CohortPoint[];
}

type State = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; cohort: Cohort };

let cache: Promise<Cohort> | null = null;

function load(): Promise<Cohort> {
  cache ??= fetch(`${import.meta.env.BASE_URL}data/cohort.json`).then((r) => {
    if (!r.ok) throw new Error("cohort.json not found");
    return r.json() as Promise<Cohort>;
  });
  return cache;
}

export function useCohort(): State {
  const [state, setState] = useState<State>({ status: "loading" });
  useEffect(() => {
    let live = true;
    load()
      .then((cohort) => live && setState({ status: "ready", cohort }))
      .catch(() => {
        cache = null;
        live && setState({ status: "error", message: "The cohort file is missing. Run python app/build_assets.py from the repository root." });
      });
    return () => {
      live = false;
    };
  }, []);
  return state;
}
