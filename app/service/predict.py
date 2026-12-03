"""Labels, subtype-level reliability (FR-20, FR-21) and the training-cohort check (FR-15)."""
import hashlib

import numpy as np

SUBTYPE_NAMES = {
    "LMS": "Leiomyosarcoma",
    "DDLPS": "Dedifferentiated liposarcoma",
    "UPS": "Undifferentiated pleomorphic sarcoma",
    "MFS": "Myxofibrosarcoma",
    "SS": "Synovial sarcoma",
    "MPNST": "Malignant peripheral nerve sheath tumour",
}
CAUTIONS = {
    "MFS": ["MFS is hard to find: its recall is low.", "It sits on the MFS and UPS boundary."],
    "UPS": ["UPS sits on the MFS and UPS boundary, where the model errs often."],
    "MPNST": ["MPNST has only 9 patients, so its figures are very uncertain."],
}


def fingerprint(values):
    """SHA-256 of one sample's raw expression, rounded to the 4 decimals of the source file."""
    rounded = np.round(np.asarray(values, dtype="<f8"), 4) + 0.0  # + 0.0 turns -0.0 into 0.0
    return hashlib.sha256(rounded.tobytes()).hexdigest()


def patient_id(sample_name):
    """TCGA-XX-XXXX, the patient part of a TCGA sample barcode."""
    return sample_name.strip().upper()[:12]


def training_overlap(sample_name, values, fingerprints):
    """fingerprints: {training sample ID: hash}. A renamed column is still caught by its values."""
    by_values = next((sample for sample, digest in fingerprints.items() if digest == fingerprint(values)), None)
    patients = {patient_id(sample): sample for sample in fingerprints}
    by_name = patients.get(patient_id(sample_name))
    matched = ([] if by_name is None else ["sample ID"]) + ([] if by_values is None else ["expression values"])
    return dict(inTrainingCohort=bool(matched), matchedBy=matched, trainingSample=by_values or by_name)


def reliability(predictions, labels):
    """Per label, from the pipeline's own held-out predictions. Counts pool all repeats."""
    table = {}
    for label in labels:
        said = predictions[predictions["predicted_subtype"] == label]
        truly = predictions[predictions["true_subtype"] == label]
        correct = int((said["true_subtype"] == label).sum())
        mistakes = said.loc[said["true_subtype"] != label, "true_subtype"].value_counts()
        table[label] = dict(
            precision=correct / len(said) if len(said) else None,
            recall=correct / len(truly) if len(truly) else None,
            correct=correct, predicted=len(said), actual=len(truly),
            # When the model says this label and is wrong, the truth is most often this one.
            confusedWith=str(mistakes.index[0]) if len(mistakes) else None,
            confusedCount=int(mistakes.iloc[0]) if len(mistakes) else 0,
        )
    return table


def predict(bundle, validation):
    """validation must have passed. The model takes raw RSEM and applies log2(x + 1) itself."""
    if not validation.ok:
        raise ValueError("Cannot predict from a file that failed validation")
    labels = bundle.model.predict(validation.matrix)
    results = []
    for name, values, label in zip(validation.samples, validation.matrix, map(str, labels)):
        results.append(dict(name=name, label=label, labelName=SUBTYPE_NAMES[label],
                            **training_overlap(name, values, bundle.fingerprints),
                            reliability=bundle.reliability[label], cautions=CAUTIONS.get(label, [])))
    return results
