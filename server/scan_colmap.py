"""Local CPU reconstruction for ObjectScan using COLMAP 3.12."""
import os
from pathlib import Path
import shutil
import struct
import subprocess
import time

if __package__:
    from .scan_mesh import read_colmap_mesh
else:
    from scan_mesh import read_colmap_mesh


class ReconstructionError(Exception):
    pass


class ColmapAdapter:
    name = "colmap-sparse-delaunay"

    def __init__(self, executable):
        path = shutil.which(executable) if executable else None
        self.executable = Path(path).absolute() if path else None
        self.available = self.executable is not None

    def reconstruct(self, images, workspace, image_count, progress):
        if not self.available:
            raise ReconstructionError("Configure CUBBIE3D_COLMAP with the COLMAP executable.")
        database = workspace / "features.db"
        sparse = workspace / "sparse"
        sparse.mkdir()
        ply = workspace / "mesh.ply"
        deadline = time.monotonic() + 20 * 60
        env = {**os.environ, "QT_QPA_PLATFORM": "offscreen", "OMP_NUM_THREADS": "2",
               "OPENBLAS_NUM_THREADS": "2"}
        with (workspace / "colmap.log").open("w+b") as log:
            def run(stage, message, command, *args):
                progress(stage)
                start = log.tell()
                try:
                    subprocess.run([str(self.executable), command, *map(str, args)], cwd=workspace,
                                   env=env, stdin=subprocess.DEVNULL, stdout=log,
                                   stderr=subprocess.STDOUT, timeout=max(0.1, deadline - time.monotonic()),
                                   check=True)
                except subprocess.TimeoutExpired:
                    raise ReconstructionError(f"{stage} exceeded the 20-minute reconstruction limit.") from None
                except (OSError, subprocess.CalledProcessError):
                    log.seek(start)
                    recent = log.read(16384)
                    if b"requires CGAL" in recent:
                        raise ReconstructionError("Install a COLMAP build with CGAL (Delaunay meshing).") from None
                    if b"unrecognised option" in recent or b"unrecognized option" in recent:
                        raise ReconstructionError("The configured COLMAP has incompatible options. Use COLMAP 3.12.") from None
                    raise ReconstructionError(message) from None

            run("Extracting photo features", "COLMAP could not read or extract features from the photos.",
                "feature_extractor", "--database_path", database, "--image_path", images,
                "--SiftExtraction.use_gpu", 0, "--SiftExtraction.num_threads", 2,
                "--SiftExtraction.max_image_size", 2000, "--SiftExtraction.max_num_features", 4096)
            run("Matching photos", "COLMAP photo matching failed.", "exhaustive_matcher",
                "--database_path", database, "--SiftMatching.use_gpu", 0, "--SiftMatching.num_threads", 2)
            run("Solving camera positions", "COLMAP could not align the photos. Try more overlapping angles.",
                "mapper", "--database_path", database, "--image_path", images,
                "--output_path", sparse, "--Mapper.multiple_models", 0, "--Mapper.num_threads", 2)
            model = sparse / "0"
            registered_file = model / "images.bin"
            registered = 0
            if registered_file.is_file():
                with registered_file.open("rb") as stream:
                    registered = int.from_bytes(stream.read(8), "little")
            if not max(6, (image_count + 1) // 2) <= registered <= image_count:
                raise ReconstructionError(
                    f"COLMAP aligned {registered} of {image_count} photos. Capture more overlapping angles.")
            run("Building sparse mesh", "COLMAP could not build a surface from the aligned photos.",
                "delaunay_mesher", "--input_path", model, "--input_type", "sparse",
                "--output_path", ply, "--DelaunayMeshing.num_threads", 2)
        if not ply.is_file():
            raise ReconstructionError("COLMAP did not produce a mesh.")
        try:
            return read_colmap_mesh(ply), registered
        except (OSError, ValueError, struct.error) as error:
            raise ReconstructionError(str(error)) from None
