"""Synthetic-only verification of the benchmark and optional feature fitting."""
import json
import math
from pathlib import Path
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools" / "objectscan_benchmark"))
sys.path.insert(0, str(ROOT / "tools"))
from record import dimensional_checks, mesh_checks, report

try:
    from scan_fit import circle_fit, plane_fit
except ImportError:
    circle_fit = plane_fit = None


class BenchmarkTests(unittest.TestCase):
    def test_nominal_digital_coupon(self):
        checks = mesh_checks(ROOT / "tools/objectscan_benchmark/calibration.stl")
        self.assertEqual(checks["bbox_mm"], [120,80,30])
        self.assertEqual(checks["edge_components"], 1)
        for key in ["boundary_edges","duplicate_faces","degenerate_faces","nonmanifold_edges","winding_conflicts"]:
            self.assertEqual(checks[key], 0)
        self.assertGreater(checks["signed_volume_mm3"],0)

    def test_empty_template_not_a_pass(self):
        path = ROOT / "tools/objectscan_benchmark"
        scores = report({}, None, dimensional_checks(path/"truth.csv",path/"measured.csv"))
        self.assertEqual(scores["targets"]["jig"]["status"], "incomplete")

    def test_guard_band(self):
        row = {"feature":"demo", "role":"holdout","status":"recorded","error_mm":.15,"guard_band_mm":.1}
        scores = report({},None,[row])["targets"]
        self.assertEqual(scores["fitted_part"]["status"], "inconclusive")
        self.assertEqual(scores["jig"]["status"], "dimensional_pass_only")
        row["error_mm"] = .6
        self.assertEqual(report({},None,[row])["targets"]["fitted_part"]["status"], "fail")

    @unittest.skipIf(circle_fit is None, "Optional NumPy not installed")
    def test_known_plane_and_circle(self):
        plane = plane_fit([[x,y,5] for x in range(4) for y in range(4)])
        self.assertAlmostEqual(plane["rmsMm"],0)
        angles = [i*2*math.pi/32 for i in range(32)]
        circle = circle_fit([[3+10*math.cos(a),4+10*math.sin(a),5] for a in angles])
        self.assertAlmostEqual(circle["diameterMm"],20)
        self.assertAlmostEqual(circle["radialRmsMm"],0)
        with self.assertRaises(ValueError):
            circle_fit([[10*math.cos(i/50),10*math.sin(i/50),0] for i in range(24)])
