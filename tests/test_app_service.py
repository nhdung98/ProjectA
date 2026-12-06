"""Acceptance tests for the app service. They need the exported bundle (see app/README.md)."""
import json
import shutil
import tempfile
import unittest
from pathlib import Path

import numpy as np
import pandas as pd

from app.service.loader import MANIFEST, ROOT, BundleError, load_bundle, sha256_file
from app.service.predict import predict, training_overlap
from app.service.validate import validate_rsem

DATASET = ROOT / "data/processed/sarc_merged_six_subtypes.tsv"


@unittest.skipUnless((ROOT / MANIFEST).is_file() and DATASET.is_file(), "export the bundle first")
class AppServiceTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.bundle = load_bundle()
        cls.example = cls.bundle.example.decode().splitlines()
        cls.data = pd.read_csv(DATASET, sep="\t")
        cls.features = [c for c in cls.data if c.startswith("gene__")]

    def check(self, lines, filename="x.tsv"):
        return validate_rsem(("\n".join(lines) + "\n").encode(), filename, self.bundle.genes)

    def edited(self, row, column, value):
        lines = list(self.example)
        cells = lines[row].split("\t")
        cells[column] = value
        lines[row] = "\t".join(cells)
        return lines

    def copy_of_bundle(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        root = Path(folder.name)
        for relative in [MANIFEST, *self.bundle.manifest["files"]]:
            (root / relative).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(ROOT / relative, root / relative)
        return root

    def test_ac01_one_changed_byte_in_the_model_is_refused(self):
        root = self.copy_of_bundle()
        load_bundle(root)
        model = root / self.bundle.manifest["roles"]["model"]
        content = bytearray(model.read_bytes())
        content[len(content) // 2] ^= 1
        model.write_bytes(content)
        with self.assertRaisesRegex(BundleError, "SHA-256"):
            load_bundle(root)

    def test_ac02_another_scikit_learn_version_is_refused(self):
        root = self.copy_of_bundle()
        relative = self.bundle.manifest["roles"]["card"]
        card = json.loads((root / relative).read_text())
        card["packages"]["scikit-learn"] = "0.0.0"
        (root / relative).write_text(json.dumps(card))
        manifest = json.loads((root / MANIFEST).read_text())
        manifest["files"][relative] = sha256_file(root / relative)
        (root / MANIFEST).write_text(json.dumps(manifest))
        with self.assertRaisesRegex(BundleError, "scikit-learn"):
            load_bundle(root)

    def test_ac03_bad_files_are_refused_with_the_reason(self):
        swapped = list(self.example)
        swapped[1], swapped[2] = swapped[2], swapped[1]
        cases = [
            ("missing gene", self.example[:5] + self.example[6:], "genes", "1 gene missing"),
            ("swapped genes", swapped, "genes", "different order"),
            ("negative", self.edited(7, 3, "-1"), "values", "is negative"),
            ("NaN", self.edited(7, 3, "NaN"), "values", "not a finite number"),
            ("empty", self.edited(7, 3, ""), "values", "is empty"),
            ("text", self.edited(7, 3, "abc"), "values", "is not a number"),
        ]
        for name, lines, kind, message in cases:
            with self.subTest(name):
                result = self.check(lines)
                self.assertFalse(result.ok)
                self.assertIn(message, " ".join(getattr(result, kind)))

    def test_layout_limits(self):
        header = self.example[0].split("\t")
        many = ["\t".join(header[:2] + [f"s{i}" for i in range(51)])]
        for name, result in [("extension", self.check(self.example, "x.xlsx")), ("samples", self.check(many)),
                             ("header", self.check(["a\tb\tc", "1\t2\t3"])), ("empty", validate_rsem(b"", "x.tsv", []))]:
            with self.subTest(name):
                self.assertFalse(result.ok)
                self.assertTrue(result.layout)

    def test_ac04_labels_match_the_model_called_directly(self):
        result = self.check(self.example)
        self.assertTrue(result.ok, result.report())
        direct = self.data.set_index("Sample ID").loc[result.samples, self.features].to_numpy(dtype=float)
        self.assertEqual([r["label"] for r in predict(self.bundle, result)], list(self.bundle.model.predict(direct)))
        self.assertTrue(all(r["inTrainingCohort"] for r in predict(self.bundle, result)))

    def test_comma_separated_file_gives_the_same_matrix(self):
        tabbed = self.check(self.example)
        commas = self.check([line.replace("\t", ",") for line in self.example], "x.csv")
        np.testing.assert_array_equal(tabbed.matrix, commas.matrix)

    def test_reliability_matches_the_pooled_confusion(self):
        """D-13: no patient-level predictions ship with the app, so reliability is checked against
        the pooled confusion matrix of the same pipeline — both aggregate the same held-out runs."""
        per_class = self.bundle.results["confusion"][self.bundle.card["pipeline"]]["all"]["perClass"]
        for label, row in self.bundle.reliability.items():
            self.assertAlmostEqual(row["recall"], per_class[label]["recall"])
            self.assertAlmostEqual(row["precision"], per_class[label]["precision"])

    def test_ac06_scores_match_the_sprint_1_report(self):
        report = dict(P02=.7717, P09=.7705, P04=.7644, P10=.7565, P03=.7527, P05=.7390, P07=.7353, P06=.7298, P13=.7294,
                      P08=.7225, P12=.7049, P11=.6511, **{"P01-ST": .1753, "P01-MF": .0968})
        shown = {p["id"]: round(p["macroF1"], 4) for p in self.bundle.results["pipelines"]}
        self.assertEqual(shown, report)
        self.assertEqual(round(self.bundle.results["metaSelect"]["mean"], 4), 0.7511)
        self.assertEqual(round(self.bundle.card["reported_performance"]["meta_select_macro_f1"], 4), 0.7511)

    def test_confusion_matrices_are_internally_consistent(self):
        labels = self.bundle.results["labels"]
        for name, table in self.bundle.results["confusion"].items():
            pooled = np.zeros((len(labels), len(labels)), dtype=int)
            for repeat in range(3):
                matrix = np.array(table[str(repeat + 1)]["matrix"])
                self.assertEqual(matrix.sum(), 254)
                pooled += matrix
                for i, label in enumerate(labels):
                    per_class = table[str(repeat + 1)]["perClass"][label]
                    self.assertAlmostEqual(per_class["recall"], matrix[i][i] / per_class["support"])
            self.assertTrue((np.array(table["all"]["matrix"]) == pooled).all())
            self.assertEqual(pooled.sum(), 762)

    def test_ac09_every_training_sample_is_recognised_even_when_renamed(self):
        values = self.data[self.features].to_numpy(dtype=float)
        for sample, row in zip(self.data["Sample ID"], values):
            overlap = training_overlap("renamed", row, self.bundle.fingerprints)
            self.assertEqual((overlap["inTrainingCohort"], overlap["trainingSample"]), (True, sample))
        noisy = values[0] * np.random.default_rng(0).uniform(0.7, 1.3, values.shape[1])
        self.assertFalse(training_overlap("renamed", noisy, self.bundle.fingerprints)["inTrainingCohort"])


if __name__ == "__main__":
    unittest.main()
