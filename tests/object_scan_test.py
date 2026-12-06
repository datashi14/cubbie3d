"""Exercise the real HTTP handler, job state transitions and calibrated STL."""
import base64
import json
from pathlib import Path
import struct
import tempfile
import threading
import time
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from server_test import MemorySocket, app
from object_scan import ScanStore, save_manifest
from scan_colmap import ColmapAdapter, ReconstructionError
from scan_floor_plan import make_floor_plan
from scan_mesh import calibrated_stl, inspect_mesh, read_colmap_mesh, multi_reference_stl


VERTICES = [(0., 0., 0.), (2., 0., 0.), (0., 1., 0.), (0., 0., 1.)]
FACES = [(0, 2, 1), (0, 1, 3), (1, 2, 3), (2, 0, 3)]
PLY_HEADER = (b"ply\nformat binary_little_endian 1.0\nelement vertex 4\nproperty float x\n"
              b"property float y\nproperty float z\nelement face 4\n"
              b"property list uchar int vertex_index\nend_header\n")
PLY = (PLY_HEADER + b"".join(struct.pack("<3f", *v) for v in VERTICES)
       + b"".join(struct.pack("<B3i", 3, *face) for face in FACES))


def photo(i):
    # Header-only fixture. The injected adapter never decodes image pixels.
    raw = (b"\xff\xd8\xff\xe1\x00\x09Exif\x00\x00" + bytes([i])
           + b"\xff\xc0\x00\x08\x08\x01\x90\x02\x58\x01\xff\xda\x00\x02\xff\xd9")
    return {"jpeg": base64.b64encode(raw).decode(), "source": "camera-picker", "fileModifiedMs": 123}


class TestAdapter:
    name = "test-mesh"
    available = True

    def __init__(self):
        self.started = threading.Event()
        self.release = threading.Event()
        self.failure = None
        self.mesh = {"vertices": VERTICES, "faces": FACES}

    def reconstruct(self, images, workspace, image_count, progress):
        progress("Matching photos")
        self.started.set()
        if not self.release.wait(3):
            raise RuntimeError("Test did not release the worker")
        if self.failure:
            raise ReconstructionError(self.failure)
        if len(list(images.glob("*.jpg"))) != image_count:
            raise RuntimeError("Missing input photos")
        return self.mesh, image_count


class ScanHttpTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.adapter = TestAdapter()
        self.store = ScanStore(self.root / "scans", self.adapter)
        self.addCleanup(self.finish_job)
        db = self.root / "db.sqlite"
        app.init_db(db)
        self.server = SimpleNamespace(database=db, static_dir=self.root, personal=True,
                                      public_origin=None, scan_store=self.store)
        self.base = "/api/object-scans"

    def finish_job(self):
        self.adapter.release.set()
        if self.store.worker:
            self.store.worker.join(4)

    def request(self, path, method="GET", body=None, cookie="", headers=None):
        data = json.dumps(body).encode() if body is not None else b""
        values = {"Host": "localhost:8787", "Content-Length": str(len(data)),
                  "Content-Type": "application/json", "Cookie": cookie, **(headers or {})}
        raw = [f"{method} {path} HTTP/1.0", *(f"{k}: {v}" for k, v in values.items()), "", ""]
        socket = MemorySocket("\r\n".join(raw).encode() + data)
        app.Handler(socket, ("127.0.0.1", 4321), self.server)
        head, payload = bytes(socket.written).split(b"\r\n\r\n", 1)
        if b"Content-Type: application/json" in head and payload:
            payload = json.loads(payload)
        return int(head.split()[1]), payload, head

    def create(self, cookie="", kind="object"):
        status, manifest, _ = self.request(self.base, "POST",
                                          {"name": "Sample scan", "camera": "Rear 1×", "lengthMm": 80, "kind": kind},
                                          cookie=cookie)
        self.assertEqual(status, 201)
        self.assertNotIn("owner", manifest)
        return self.base + "/" + manifest["id"]

    def add_photos(self, url, cookie=""):
        for i in range(8):
            status, manifest, _ = self.request(url + "/photos", "POST", photo(i), cookie=cookie)
            self.assertEqual(status, 200, manifest)
        return manifest

    def wait_until(self, url, status):
        deadline = time.monotonic() + 4
        while time.monotonic() < deadline:
            _, manifest, _ = self.request(url)
            if manifest["status"] == status:
                return manifest
            time.sleep(.01)
        self.fail(manifest)

    def test_capture_to_calibrated_stl(self):
        url = self.create()
        self.assertEqual(self.request(url + "/process", "POST", {})[0], 400)
        self.assertEqual(self.request(url + "/photos", "POST", {**photo(0), "jpeg": "bad!"})[0], 400)
        manifest = self.add_photos(url)
        self.assertEqual(manifest["camera"]["notes"], "Rear 1×")
        self.assertEqual(manifest["photos"][0]["width"], 600)
        self.assertTrue(manifest["photos"][0]["exifPresent"])
        _, retry, _ = self.request(url + "/photos", "POST", photo(0))
        self.assertEqual(len(retry["photos"]), 8)
        self.assertEqual(self.request(url + "/process", "POST", {})[1]["status"], "queued")
        self.assertTrue(self.adapter.started.wait(2))
        self.assertEqual(self.request(url)[1]["stage"], "Matching photos")
        self.assertEqual(self.request(url + "/photos", "POST", photo(8))[0], 409)
        self.assertEqual(self.request(url, "DELETE", {})[0], 409)
        self.assertEqual(self.request(url + "/process", "POST", {})[1]["status"], "processing")
        self.adapter.release.set()
        manifest = self.wait_until(url, "ready")
        self.assertEqual(manifest["mesh"]["registeredPhotos"], 8)
        self.assertEqual(self.request(url + "/mesh")[1]["faces"], [list(face) for face in FACES])
        self.assertEqual(self.request(url + "/model.stl")[0], 409)
        self.assertEqual(self.request(url + "/calibration", "PUT", {"vertices": [0, 0], "lengthMm": 80})[0], 400)
        self.assertEqual(self.request(url + "/calibration", "PUT", {"vertices": [False, 1], "lengthMm": 80})[0], 400)
        status, manifest, _ = self.request(url + "/calibration", "PUT", {"vertices": [0, 1], "lengthMm": 80})
        self.assertEqual(status, 200, manifest)
        self.assertEqual(manifest["calibration"]["validation"]["dimensions"], [80, 40, 40])
        self.assertEqual(manifest["calibration"]["validation"]["boundaryEdges"], 0)
        self.assertNotIn("file", manifest["calibration"])
        status, stl, headers = self.request(url + "/model.stl")
        self.assertEqual((status, len(stl), struct.unpack_from("<I", stl, 80)[0]), (200, 84 + 4 * 50, 4))
        self.assertIn(b'filename="objectscan-mm.stl"', headers)
        self.assertIn(80.0, struct.unpack_from("<12fH", stl, 84)[3:12])
        self.assertEqual(self.request(url + "/model.stl", "HEAD")[1], b"")
        status, manifest, _ = self.request(url + "/calibration", "PUT", {"references": [
            {"vertices":[0,1],"lengthMm":80}, {"vertices":[0,2],"lengthMm":40},
            {"vertices":[0,3],"lengthMm":40}]})
        self.assertEqual(status, 200)
        self.assertEqual(manifest["calibration"]["method"], "multi-reference-lengths")
        self.assertEqual(manifest["calibration"]["residuals"]["maxAbsMm"], 0)

        self.assertEqual(self.request(url, "DELETE", {})[0], 200)
        self.assertEqual(self.request(url + "/model.stl")[0], 404)

    def test_room_floor_plan_saves_after_reconstruction(self):
        url = self.create(kind="room")
        outline = {"corners": [0, 1, 2], "firstWallMm": 4000}
        self.assertEqual(self.request(url + "/floor-plan", "PUT", outline)[0], 409)
        self.add_photos(url)
        self.adapter.release.set()
        self.assertEqual(self.request(url + "/process", "POST", {})[0], 202)
        self.wait_until(url, "ready")
        self.assertEqual(self.request(url + "/floor-plan", "PUT", {**outline, "corners": [0, 1, 1]})[0], 400)
        status, manifest, _ = self.request(url + "/floor-plan", "PUT", outline)
        self.assertEqual(status, 200, manifest)
        self.assertEqual(manifest["kind"], "room")
        self.assertEqual(manifest["floorPlan"]["outline"], [[0, 0], [4000, 0], [0, 2000]])
        self.assertEqual(manifest["floorPlan"]["areaM2"], 4)
        self.assertEqual(self.request(url)[1]["floorPlan"], manifest["floorPlan"])
        self.assertEqual(self.request(url + "/model.stl")[0], 409)

    def test_room_map_estimates_furniture_and_openings(self):
        self.adapter.mesh = {
            "vertices": [(0, 0, 0), (4, 0, 0), (4, 0, 3), (0, 0, 3),
                         (.4, 0, .3), (1.4, .9, .9), (.8, 1.1, .7),
                         (2, 0, 0), (2.8, 2, 0), (2.8, 0, 0)],
            "faces": [(0, 1, 2), (0, 2, 3), (4, 5, 6), (7, 8, 9)],
        }
        url = self.create(kind="room")
        map_url = url + "/room-map"
        add = {"operation": "add", "kind": "cabinet", "name": "Sink cabinet", "vertices": [4, 5]}
        self.assertEqual(self.request(map_url, "PUT", add)[0], 409)
        self.add_photos(url)
        self.adapter.release.set()
        self.request(url + "/process", "POST", {})
        self.wait_until(url, "ready")
        plan = {"corners": [0, 1, 2, 3], "firstWallMm": 4000}
        _, manifest, _ = self.request(url + "/floor-plan", "PUT", plan)
        self.assertIn(manifest["roomMap"]["heightSource"], ("mesh", "assumed"))
        status, manifest, _ = self.request(map_url, "PUT", add)
        self.assertEqual(status, 200, manifest)
        cabinet = manifest["roomMap"]["items"][0]
        self.assertAlmostEqual(cabinet["widthMm"], 1000)
        self.assertAlmostEqual(cabinet["depthMm"], 600)
        self.assertAlmostEqual(cabinet["heightMm"], 900)
        self.assertEqual(len(self.request(map_url, "PUT", add)[1]["roomMap"]["items"]), 1)
        door = {"operation": "add", "kind": "door", "name": "Door", "vertices": [7, 8]}
        self.assertEqual(self.request(map_url, "PUT", {**door, "vertices": [4, 5]})[0], 400)
        status, manifest, _ = self.request(map_url, "PUT", door)
        self.assertEqual(status, 200, manifest)
        entry = manifest["roomMap"]["items"][1]
        self.assertEqual(entry["wall"], 0)
        self.assertAlmostEqual(entry["widthMm"], 800)
        self.assertEqual(entry["heightMm"], 2000)
        _, manifest, _ = self.request(url + "/floor-plan", "PUT", {**plan, "firstWallMm": 4200})
        self.assertAlmostEqual(manifest["roomMap"]["items"][0]["widthMm"], 1050)
        _, manifest, _ = self.request(map_url, "PUT", {"operation": "height", "heightMm": 2600})
        self.assertEqual(manifest["roomMap"]["heightSource"], "entered")
        self.assertEqual(manifest["roomMap"]["heightMm"], 2600)
        _, manifest, _ = self.request(map_url, "PUT", {"operation": "remove", "id": entry["id"]})
        self.assertEqual([item["name"] for item in manifest["roomMap"]["items"]], ["Sink cabinet"])
        self.assertEqual(self.request(url)[1]["roomMap"], manifest["roomMap"])

    def test_missing_adapter_failure_retry_and_restart(self):
        url = self.create()
        self.add_photos(url)
        self.adapter.available = False
        self.assertFalse(self.request(self.base)[1]["available"])
        self.assertEqual(self.request(url + "/process", "POST", {})[0], 503)
        self.adapter.available = True
        self.adapter.failure = "No matching angles"
        self.adapter.release.set()
        self.assertEqual(self.request(url + "/process", "POST", {})[0], 202)
        self.assertEqual(self.wait_until(url, "failed")["error"], "No matching angles")
        self.finish_job()
        self.adapter.failure = None
        self.assertEqual(self.request(url + "/process", "POST", {})[0], 202)
        self.wait_until(url, "ready")
        self.finish_job()
        folder = self.store.root / url.rsplit("/", 1)[-1]
        manifest = self.store.get(folder)
        save_manifest(folder, {**manifest, "status": "processing"})
        restarted = ScanStore(self.store.root, self.adapter)
        self.assertEqual(restarted.get(folder)["status"], "failed")

    def test_remote_store_uses_existing_auth_and_owner(self):
        def account(name):
            status, _, headers = self.request("/api/auth/register", "POST",
                {"name": name, "email": f"{name}@example.test", "password": "correct horse battery"})
            self.assertEqual(status, 201)
            return next(row.split(b": ", 1)[1].split(b";", 1)[0].decode()
                        for row in headers.split(b"\r\n") if row.startswith(b"Set-Cookie: "))

        alice, bob = account("alice"), account("bob")
        self.server.personal = False
        self.assertEqual(self.request(self.base)[0], 401)
        url = self.create(alice)
        self.assertEqual(self.request(url, cookie=bob)[0], 404)
        self.assertEqual(self.request(url + "/model.stl", cookie=bob)[0], 404)
        self.assertEqual(self.request(self.base, cookie=bob)[1]["scans"], [])
        self.assertEqual(self.request(url, "DELETE", {}, alice, {"Origin": "https://elsewhere.test"})[0], 403)
        self.assertEqual(self.request(url, cookie=alice)[0], 200)


class ColmapAndMeshTests(unittest.TestCase):
    def test_command_contract_and_binary_ply(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            adapter = ColmapAdapter("missing-test-executable")
            self.assertFalse(adapter.available)
            adapter.executable, adapter.available = root / "colmap", True
            phases, calls = [], []

            def run(args, **kwargs):
                self.assertTrue(kwargs["check"])
                self.assertEqual(kwargs["env"]["QT_QPA_PLATFORM"], "offscreen")
                calls.append(args[1:])
                if args[1] == "mapper":
                    model = root / "sparse" / "0"
                    model.mkdir()
                    (model / "images.bin").write_bytes(struct.pack("<Q", 8))
                if args[1] == "delaunay_mesher":
                    (root / "mesh.ply").write_bytes(PLY)

            with patch("scan_colmap.subprocess.run", side_effect=run):
                mesh, registered = adapter.reconstruct(root / "images", root, 8, phases.append)
            self.assertEqual(registered, 8)
            self.assertEqual(len(phases), 4)
            self.assertEqual([cmd[0] for cmd in calls],
                             ["feature_extractor", "exhaustive_matcher", "mapper", "delaunay_mesher"])
            for cmd, flag in zip(calls, ("--SiftExtraction.use_gpu", "--SiftMatching.use_gpu")):
                self.assertEqual(cmd[cmd.index(flag) + 1], "0")
            self.assertEqual(calls[-1][calls[-1].index("--input_type") + 1], "sparse")
            self.assertEqual(inspect_mesh(**mesh)["triangles"], 4)
            (root / "bad.ply").write_bytes(PLY[:-1])
            with self.assertRaisesRegex(ValueError, "incomplete"):
                read_colmap_mesh(root / "bad.ply")

    def test_dense_command_contract(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            adapter = ColmapAdapter("missing-test-executable", "dense")
            adapter.executable, adapter.available = root / "colmap", True
            calls = []
            def run(args, **kwargs):
                calls.append(args)
                if args[1] == "mapper":
                    model = root / "sparse" / "0"
                    model.mkdir()
                    (model / "images.bin").write_bytes(struct.pack("<Q", 8))
                if args[1] == "delaunay_mesher":
                    (root / "mesh.ply").write_bytes(PLY)
            with patch("scan_colmap.subprocess.run", side_effect=run):
                mesh, registered = adapter.reconstruct(root / "images", root, 8, lambda _: None)
            self.assertEqual(registered, 8)
            self.assertEqual([c[1] for c in calls], ["feature_extractor", "exhaustive_matcher",
                "mapper", "image_undistorter", "patch_match_stereo", "stereo_fusion", "delaunay_mesher"])
            self.assertEqual(calls[-1][calls[-1].index("--input_type")+1], "dense")
            self.assertEqual(len(mesh["faces"]), 4)

    def test_multi_reference_scale_and_residuals(self):
        mesh = {"vertices": VERTICES, "faces": FACES, "validation": inspect_mesh(VERTICES, FACES)}
        refs = [{"vertices":[0,1],"lengthMm":80},{"vertices":[0,2],"lengthMm":40},
                {"vertices":[0,3],"lengthMm":40}]
        _, scale, validation, diagnostics = multi_reference_stl(mesh, refs)
        self.assertEqual(scale, 40)
        self.assertEqual(validation["dimensions"], [80,40,40])
        self.assertEqual(diagnostics["maxAbsMm"], 0)
        refs[2]["lengthMm"] = 41
        _, _, _, diagnostics = multi_reference_stl(mesh, refs)
        self.assertGreater(diagnostics["maxAbsMm"], 0)
        refs[2]["vertices"] = [1,0]
        with self.assertRaisesRegex(ValueError, "distinct"):
            multi_reference_stl(mesh, refs)

    def test_geometry_validation(self):
        with self.assertRaisesRegex(ValueError, "degenerate"):
            inspect_mesh(VERTICES, [(0, 0, 1)])
        with self.assertRaisesRegex(ValueError, "duplicate"):
            inspect_mesh(VERTICES, [(0, 2, 1), (1, 2, 0)])
        points = [VERTICES[0], VERTICES[1], VERTICES[2], (2. + 1e-9, 0., 0.)]
        faces = [(0, 1, 2), (1, 3, 2)]
        validation = inspect_mesh(points, faces)
        self.assertEqual(validation["boundaryEdges"], 4)
        with self.assertRaisesRegex(ValueError, "degenerate"):
            calibrated_stl({"vertices": points, "faces": faces, "validation": validation}, [0, 1], 100)


class FloorPlanGeometryTests(unittest.TestCase):
    def test_rotated_concave_outline(self):
        # A 4×3 floor with a 2×1 notch, rotated arbitrarily about the first wall.
        points = [(0, 0), (4, 0), (4, 3), (2, 3), (2, 2), (0, 2)]
        rotated = [(x + 2, y * .6 - 5, y * .8 + 2) for x, y in points]
        plan = make_floor_plan(rotated, list(range(6)), 4000)
        self.assertAlmostEqual(plan["areaM2"], 10)
        for actual, expected in zip(plan["wallsMm"], [4000, 3000, 2000, 1000, 2000, 2000]):
            self.assertAlmostEqual(actual, expected)

    def test_rejects_crossings_and_off_plane_corners(self):
        with self.assertRaisesRegex(ValueError, "crosses"):
            make_floor_plan([(0, 0, 0), (4, 4, 0), (0, 4, 0), (4, 0, 0)], [0, 1, 2, 3], 4000)
        with self.assertRaisesRegex(ValueError, "floor plane"):
            make_floor_plan([(0, 0, 0), (4, 0, 0), (4, 3, 0), (0, 3, 2)], [0, 1, 2, 3], 4000)
