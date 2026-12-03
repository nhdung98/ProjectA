import { NavLink, Route, Routes, useLocation } from "react-router-dom";
import { lazy, Suspense, useEffect } from "react";
import { Overview } from "./pages/Overview";
import { HowItWorks } from "./pages/HowItWorks";
import { Predict } from "./pages/Predict";
import { PatientExplorer } from "./pages/PatientExplorer";
import { Results } from "./pages/Results";
import { ModelCard } from "./pages/ModelCard";

const Tour = lazy(() => import("./pages/Tour").then((m) => ({ default: m.Tour })));

const PAGES = [
  { to: "/", label: "Overview", end: true },
  { to: "/tour", label: "Presentation" },
  { to: "/how-it-works", label: "How it works" },
  { to: "/predict", label: "Predict" },
  { to: "/patients", label: "Patient explorer" },
  { to: "/results", label: "Results" },
  { to: "/model-card", label: "Model card" },
];

export function App() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  // The presentation takes the whole screen. The research-only banner stays.
  if (pathname === "/tour")
    return (
      <div className="tour-shell">
        <div className="banner" role="note">
          <strong>Research demonstration only.</strong> Not validated for clinical use. Trained on 254 TCGA-SARC patients.
        </div>
        <Suspense fallback={<div style={{ flex: 1 }} />}>
          <Tour />
        </Suspense>
      </div>
    );
  return (
    <>
      <div className="banner" role="note">
        <strong>Research demonstration only.</strong> Not validated for clinical use. Trained on 254 TCGA-SARC patients.
      </div>
      <div className="shell">
        <header className="rail">
          <NavLink to="/" className="mark" aria-label="Sarcoma Subtype Atlas, home">
            <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
              <rect width="32" height="32" rx="8" fill="#0e0a22" />
              <circle cx="11" cy="12" r="4" fill="#5b8cff" />
              <circle cx="21" cy="11" r="3" fill="#e8508c" />
              <circle cx="17" cy="21" r="4.5" fill="#ff8a3d" />
            </svg>
            <span>Sarcoma Subtype Atlas</span>
          </NavLink>
          <nav aria-label="Pages">
            {PAGES.map((p) => (
              <NavLink key={p.to} to={p.to} end={p.end}>
                {p.label}
              </NavLink>
            ))}
          </nav>
          <p className="rail-foot">Project A, Swinburne COS40005. Data: TCGA-SARC via cBioPortal.</p>
        </header>
        <main id="main">
          <Routes>
            <Route path="/" element={<Overview />} />
            <Route path="/how-it-works" element={<HowItWorks />} />
            <Route path="/predict" element={<Predict />} />
            <Route path="/patients" element={<PatientExplorer />} />
            <Route path="/results" element={<Results />} />
            <Route path="/model-card" element={<ModelCard />} />
            <Route path="*" element={<Overview />} />
          </Routes>
        </main>
      </div>
    </>
  );
}
