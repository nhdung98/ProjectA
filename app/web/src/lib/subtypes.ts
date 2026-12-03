export const SUBTYPES = ["LMS", "DDLPS", "UPS", "MFS", "SS", "MPNST"] as const;
export type Subtype = (typeof SUBTYPES)[number];

export const SUBTYPE_NAMES: Record<Subtype, string> = {
  LMS: "Leiomyosarcoma",
  DDLPS: "Dedifferentiated liposarcoma",
  UPS: "Undifferentiated pleomorphic sarcoma",
  MFS: "Myxofibrosarcoma",
  SS: "Synovial sarcoma",
  MPNST: "Malignant peripheral nerve sheath tumour",
};

// Chosen to stay separable on the dark viewport and on the light page.
export const SUBTYPE_COLORS: Record<Subtype, string> = {
  LMS: "#5b8cff",
  DDLPS: "#f2c14e",
  UPS: "#e8508c",
  MFS: "#ff8a3d",
  SS: "#2ec4b6",
  MPNST: "#a98bff",
};

// Subtypes with a documented caveat in the Round B results.
export const CAUTION: Partial<Record<Subtype, string>> = {
  MFS: "Hard to find in Round B: recall is low. Often confused with UPS.",
  MPNST: "Very few patients, so one prediction moves its recall noticeably.",
};
