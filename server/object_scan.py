"""Private scan manifests, a single reconstruction worker, and export routes."""
import base64
import binascii
from collections import deque
from datetime import datetime, timezone
from pathlib import Path
import hashlib
import json
import logging
import re
import secrets
import shutil
import struct
import tempfile
import threading

if __package__:
    from .scan_colmap import ReconstructionError
    from .scan_floor_plan import make_floor_plan
    from .scan_mesh import calibrated_stl, inspect_mesh, multi_reference_stl
    from .scan_room_map import ITEMS, OPENINGS, MAX_ITEMS, room_map
else:
    from scan_colmap import ReconstructionError
    from scan_floor_plan import make_floor_plan
    from scan_mesh import calibrated_stl, inspect_mesh, multi_reference_stl
    from scan_room_map import ITEMS, OPENINGS, MAX_ITEMS, room_map

MIN_PHOTOS = 8
MAX_PHOTOS = 48
MAX_PHOTO = 5 * 1024 * 1024
ACTIVE = {"queued", "processing"}
ROUTE = re.compile(r"/api/object-scans/([a-f0-9]{24})(?:/(photos|process|mesh|calibration|floor-plan|room-map|model\.stl))?")
JPEG_FRAME_MARKERS = {0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf}


class ScanError(Exception):
    def __init__(self, status, message):
        self.status = status
        super().__init__(message)


def require(condition, status, message):
    if not condition:
        raise ScanError(status, message)


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def atomic_write(path, data):
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_bytes(data)
    temporary.replace(path)


def save_manifest(folder, manifest):
    manifest["updatedAt"] = now()
    atomic_write(folder / "manifest.json", json.dumps(manifest, allow_nan=False).encode())


def jpeg_metadata(data):
    require(data.startswith(b"\xff\xd8") and data.endswith(b"\xff\xd9"), 400, "Upload a complete JPEG photo.")
    offset, exif, dimensions = 2, False, None
    while offset + 4 < len(data) and data[offset] == 0xff:
        offset += 1
        if data[offset] == 0xff:
            continue
        marker = data[offset]
        size = int.from_bytes(data[offset + 1:offset + 3], "big")
        end = offset + 1 + size
        if size < 2 or end > len(data):
            break
        segment = data[offset + 3:end]
        if marker == 0xe1 and segment.startswith(b"Exif\0\0"):
            exif = True
        if marker in JPEG_FRAME_MARKERS and len(segment) >= 6:
            height, width = struct.unpack_from(">HH", segment, 1)
            dimensions = width, height
        if marker == 0xda and dimensions:
            width, height = dimensions
            require(min(width, height) >= 320 and width * height <= 25_000_000,
                    400, "Use photos at least 320 pixels per side and at most 25 megapixels.")
            return {"width": width, "height": height, "exifPresent": exif}
        offset = end
    raise ScanError(400, "The JPEG is missing readable image headers.")


def photo_from_body(body):
    encoded = body.get("jpeg")
    require(isinstance(encoded, str), 400, "Send a JPEG photo.")
    require(len(encoded) <= (MAX_PHOTO + 2) // 3 * 4, 413, "Send a JPEG photo up to 5 MiB.")
    try:
        raw = base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error):
        raise ScanError(400, "The JPEG upload is invalid.") from None
    require(len(raw) <= MAX_PHOTO, 413, "Send a JPEG photo up to 5 MiB.")
    metadata = jpeg_metadata(raw)
    source = body.get("source")
    require(source in ["camera-picker", "image-upload"], 400, "Choose a photo source.")
    modified = body.get("fileModifiedMs")
    require(modified is None or (type(modified) is int and 0 <= modified < 2**53), 400,
            "Invalid source photo timestamp.")
    return raw, {**metadata, "source": source, "fileModifiedMs": modified, "bytes": len(raw),
                 "sha256": hashlib.sha256(raw).hexdigest(), "receivedAt": now()}


class ScanStore:
    def __init__(self, root, adapter):
        self.root, self.adapter = root, adapter
        self.lock = threading.RLock()
        self.pending = deque()
        self.worker = None
        self.active_count = 0
        for path in root.glob("*/manifest.json"):
            manifest = json.loads(path.read_text())
            if manifest["status"] in ACTIVE:
                manifest.update(status="failed", stage=None, error="The server stopped during reconstruction. Try again.")
                save_manifest(path.parent, manifest)

    def dispatch(self, owner, method, path, body):
        with self.lock:
            if path == "/api/object-scans":
                if method == "GET":
                    return 200, self.list(owner)
                if method == "POST":
                    return 201, self.create(owner, body)
                raise ScanError(405, "Method unavailable.")
            match = ROUTE.fullmatch(path)
            require(match, 404, "Scan unavailable.")
            ident, action = match.groups()
            folder = self.root / ident
            manifest = self.get(folder, owner)
            if action is None and method == "GET":
                return 200, self.public(manifest)
            if action is None and method == "DELETE":
                require(manifest["status"] not in ACTIVE, 409, "Wait for reconstruction before deleting the scan.")
                shutil.rmtree(folder)
                return 200, {"ok": True}
            if action == "photos" and method == "POST":
                return 200, self.add_photo(folder, manifest, body)
            if action == "process" and method == "POST":
                return 202, self.enqueue(folder, manifest)
            if action == "mesh" and method == "GET":
                return 200, self.mesh(folder, manifest)
            if action == "calibration" and method == "PUT":
                return 200, self.calibrate(folder, manifest, body)
            if action == "floor-plan" and method == "PUT":
                return 200, self.floor_plan(folder, manifest, body)
            if action == "room-map" and method == "PUT":
                return 200, self.update_room_map(folder, manifest, body)
            if action == "model.stl" and method == "GET":
                require(manifest["status"] == "ready" and manifest["calibration"], 409,
                        "Calibrate the mesh before downloading STL.")
                return 200, (folder / manifest["calibration"]["file"]).read_bytes()
            raise ScanError(405, "Method unavailable.")

    @staticmethod
    def public(manifest):
        result = {key: val for key, val in manifest.items() if key not in ("owner", "roomAnnotations", "roomHeightMm")}
        result.setdefault("kind", "object")
        result.setdefault("floorPlan", None)
        result.setdefault("roomMap", None)
        if result["calibration"]:
            result["calibration"] = {key: val for key, val in result["calibration"].items() if key != "file"}
        return result

    def list(self, owner):
        scans = []
        for path in self.root.glob("*/manifest.json"):
            scan = json.loads(path.read_text())
            if scan["owner"] == owner:
                scans.append({key: scan[key] for key in ("id", "name", "status", "updatedAt")})
        return {"available": self.adapter.available, "minPhotos": MIN_PHOTOS, "maxPhotos": MAX_PHOTOS,
                "scans": sorted(scans, key=lambda scan: scan["updatedAt"], reverse=True)}

    def get(self, folder, owner=None):
        path = folder / "manifest.json"
        require(path.is_file(), 404, "Scan unavailable.")
        manifest = json.loads(path.read_text())
        require(owner is None or owner == manifest["owner"], 404, "Scan unavailable.")
        return manifest

    def create(self, owner, body):
        name = body.get("name")
        camera = body.get("camera", "")
        length = body.get("lengthMm")
        kind = body.get("kind", "object")
        require(kind in ("room", "object"), 400, "Choose a room or an object scan.")
        require(isinstance(name, str) and 0 < len(name.strip()) <= 100, 400, "Enter an object name up to 100 characters.")
        require(isinstance(camera, str) and len(camera.strip()) <= 120, 400, "Use up to 120 characters for the camera notes.")
        minimum = 10 if kind == "room" else 0.1
        require(length is None or (type(length) in (int, float) and minimum <= length <= 100_000), 400,
                f"Enter a reference length between {minimum} and 100,000 mm.")
        require(len(self.list(owner)["scans"]) < 12 and len(list(self.root.glob("*/manifest.json"))) < 40,
                429, "Scan storage is full. Delete an old scan to make room.")
        ident = secrets.token_hex(12)
        folder = self.root / ident
        self.root.mkdir(mode=0o700, exist_ok=True)
        folder.mkdir(mode=0o700)
        try:
            (folder / "images").mkdir()
            manifest = {"version": 1, "id": ident, "owner": owner, "name": name.strip(), "kind": kind,
                        "createdAt": now(), "camera": {"notes": camera.strip()},
                        "scaleReference": {"lengthMm": length} if length is not None else None,
                        "photos": [], "status": "capturing", "stage": None, "error": None,
                        "adapter": self.adapter.name, "mesh": None, "calibration": None, "floorPlan": None}
            save_manifest(folder, manifest)
        except OSError:
            shutil.rmtree(folder, ignore_errors=True)
            raise
        return self.public(manifest)

    def add_photo(self, folder, manifest, body):
        require(manifest["status"] in ("capturing", "failed"), 409, "This scan is closed for capture.")
        raw, photo = photo_from_body(body)
        if any(existing["sha256"] == photo["sha256"] for existing in manifest["photos"]):
            return self.public(manifest)
        require(len(manifest["photos"]) < MAX_PHOTOS, 409, f"A scan supports up to {MAX_PHOTOS} photos.")
        photo["file"] = f"{len(manifest['photos']) + 1:03}.jpg"
        atomic_write(folder / "images" / photo["file"], raw)
        manifest["photos"].append(photo)
        manifest.update(status="capturing", stage=None, error=None)
        save_manifest(folder, manifest)
        return self.public(manifest)

    def enqueue(self, folder, manifest):
        require(self.adapter.available, 503, "COLMAP is unavailable. Ask the server operator to configure ObjectScan.")
        if manifest["status"] in ACTIVE:
            return self.public(manifest)
        require(manifest["status"] in ("capturing", "failed"), 409, "This scan already has a mesh.")
        require(len(manifest["photos"]) >= MIN_PHOTOS, 400, f"Add at least {MIN_PHOTOS} distinct photos.")
        require(self.active_count < 3, 429, "The reconstruction queue is full. Try again shortly.")
        manifest.update(status="queued", stage=None, error=None)
        save_manifest(folder, manifest)
        self.pending.append(folder)
        self.active_count += 1
        if self.worker is None:
            self.worker = threading.Thread(target=self.run, name="ObjectScan", daemon=True)
            self.worker.start()
        return self.public(manifest)

    def run(self):
        while True:
            with self.lock:
                if not self.pending:
                    self.worker = None
                    return
                folder = self.pending.popleft()
            try:
                self.reconstruct(folder)
            except Exception:
                logging.exception("Could not update ObjectScan job %s", folder.name)
            finally:
                with self.lock:
                    self.active_count -= 1

    def reconstruct(self, folder):
        def update(**fields):
            with self.lock:
                manifest = self.get(folder)
                manifest.update(fields)
                save_manifest(folder, manifest)
                return len(manifest["photos"])

        try:
            count = update(status="processing", stage="Preparing photos", adapter=self.adapter.name)
            # Stage only photos referenced by the committed manifest.
            with tempfile.TemporaryDirectory(prefix="job-", dir=folder) as temp:
                workspace = Path(temp)
                images = workspace / "images"
                images.mkdir()
                for photo in self.get(folder)["photos"]:
                    shutil.copyfile(folder / "images" / photo["file"], images / photo["file"])
                try:
                    mesh, registered = self.adapter.reconstruct(
                        images, workspace, count, lambda stage: update(stage=stage))
                finally:
                    log = workspace / "colmap.log"
                    if log.exists():
                        log.replace(folder / "colmap.log")
            validation = inspect_mesh(mesh["vertices"], mesh["faces"])
            mesh["validation"] = validation
            atomic_write(folder / "mesh.json", json.dumps(mesh, separators=(",", ":"), allow_nan=False).encode())
            update(status="ready", stage=None, mesh={**validation, "registeredPhotos": registered})
        except (ReconstructionError, ValueError) as error:
            update(status="failed", stage=None, error=str(error))
        except Exception:
            logging.exception("ObjectScan reconstruction failed for %s", folder.name)
            update(status="failed", stage=None, error="The server could not complete reconstruction. Check the server log.")

    @staticmethod
    def mesh(folder, manifest):
        require(manifest["status"] == "ready", 409, "The mesh is still unavailable.")
        return json.loads((folder / "mesh.json").read_text())

    def floor_plan(self, folder, manifest, body):
        require(manifest.get("kind") == "room", 409, "Create a room scan to save a floor plan.")
        mesh = self.mesh(folder, manifest)
        length = body.get("firstWallMm")
        require(type(length) in (int, float) and 10 <= length <= 100_000, 400,
                "Enter the measured first wall length between 10 and 100,000 mm.")
        try:
            plan = make_floor_plan(mesh["vertices"], body.get("corners"), length)
        except ValueError as error:
            raise ScanError(400, str(error)) from None
        manifest["floorPlan"] = plan
        manifest["roomMap"] = room_map(mesh["vertices"], plan, manifest.get("roomAnnotations", []),
                                        manifest.get("roomHeightMm"))
        manifest["scaleReference"] = {"lengthMm": length}
        save_manifest(folder, manifest)
        return self.public(manifest)

    def update_room_map(self, folder, manifest, body):
        plan = manifest.get("floorPlan")
        require(manifest.get("kind") == "room" and plan, 409, "Create a floor plan before mapping the room.")
        vertices = self.mesh(folder, manifest)["vertices"]
        annotations = manifest.get("roomAnnotations", [])
        height = manifest.get("roomHeightMm")
        operation = body.get("operation")
        added = None
        if operation == "add":
            kind, name, picks = (body.get(key) for key in ("kind", "name", "vertices"))
            require(kind in ITEMS + OPENINGS, 400, "Choose a supported room item type.")
            require(isinstance(name, str) and 0 < len(name.strip()) <= 80, 400, "Enter an item name up to 80 characters.")
            require(isinstance(picks, list) and len(picks) == 2
                    and all(type(i) is int and 0 <= i < len(vertices) for i in picks) and picks[0] != picks[1],
                    400, "Mark two distinct vertices on the scan.")
            if any(item["kind"] == kind and item["name"] == name.strip()
                   and set(item["vertices"]) == set(picks) for item in annotations):
                return self.public(manifest)
            require(len(annotations) < MAX_ITEMS, 409, f"The room map supports up to {MAX_ITEMS} items.")
            added = {"id": secrets.token_hex(8), "kind": kind, "name": name.strip(), "vertices": picks}
            annotations = [*annotations, added]
        elif operation == "remove":
            annotations = [item for item in annotations if item["id"] != body.get("id")]
            require(len(annotations) < len(manifest.get("roomAnnotations", [])), 404, "Room item unavailable.")
        elif operation == "height":
            height = body.get("heightMm")
            require(height is None or (type(height) in (int, float) and 200 <= height <= 12000),
                    400, "Enter a room height between 200 and 12,000 mm, or leave it blank to use an estimate.")
        else:
            raise ScanError(400, "Choose an operation for the room map.")
        result = room_map(vertices, plan, annotations, height)
        if added and result["items"][-1].get("error"):
            raise ScanError(400, result["items"][-1]["error"])
        manifest.update(roomAnnotations=annotations, roomHeightMm=height, roomMap=result)
        save_manifest(folder, manifest)
        return self.public(manifest)

    def calibrate(self, folder, manifest, body):
        mesh = self.mesh(folder, manifest)
        references = body.get("references")
        try:
            if references is not None:
                output, scale, validation, diagnostics = multi_reference_stl(mesh, references)
                calibration = {"references": references, "residuals": diagnostics,
                               "method": "multi-reference-lengths"}
                reference = {"lengthMm": references[0]["lengthMm"]}
            else:
                length = body.get("lengthMm")
                require(type(length) in (int, float) and 0.1 <= length <= 100_000, 400,
                        "Enter a reference length between 0.1 and 100,000 mm.")
                endpoints = body.get("vertices")
                output, scale, validation = calibrated_stl(mesh, endpoints, length)
                calibration = {"vertices": endpoints, "method": "manual-mesh-vertices"}
                reference = {"lengthMm": length}
        except ValueError as error:
            raise ScanError(400, str(error)) from None
        previous = manifest["calibration"]
        filename = f"{secrets.token_hex(8)}.stl"
        atomic_write(folder / filename, output)
        manifest["scaleReference"] = reference
        manifest["calibration"] = {**calibration, "mmPerUnit": scale, "validation": validation,
                                   "file": filename, "units": "mm"}
        save_manifest(folder, manifest)
        if previous:
            (folder / previous["file"]).unlink(missing_ok=True)
        return self.public(manifest)
