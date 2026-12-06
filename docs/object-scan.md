# ObjectScan

ObjectScan captures overlapping photos through the Cubbie3D browser app, reconstructs a sparse triangle mesh on the Cubbie3D server, and exports a binary STL after you set its scale. Use **ObjectScan** in the workbench sidebar.

## Run locally

Install a [COLMAP 3.12 build](https://colmap.github.io/install.html) with CGAL enabled for Delaunay meshing. The CLI adapter targets 3.12.6 and uses CPU SIFT and sparse Delaunay meshing. Confirm that `colmap delaunay_mesher -h` lists the sparse input mode. Point Cubbie3D to the executable.

```sh
CUBBIE3D_COLMAP=colmap python3 server/app.py
```

Some distribution builds omit CGAL. On Linux x86-64, the [conda-forge COLMAP package](https://anaconda.org/conda-forge/colmap) has a verified CPU build with meshing enabled. If you use Conda, you can install it into a separate environment.

```sh
conda create -n cubbie3d-scan -c conda-forge 'colmap=3.12.6=cpu_h2bfc89d_1'
conda activate cubbie3d-scan
CUBBIE3D_COLMAP=colmap python3 server/app.py
```

Open `http://127.0.0.1:8787/object-scan/`. On a phone, use an existing trusted Cubbie3D server reachable from the phone and sign in from **Projects** before opening ObjectScan. Use the same server address and account on both devices to share scan sessions. An anonymous session on the loopback address belongs to the local workspace. Set any HTTPS proxy body limit to at least 8 MiB for photo requests. See [server and HTTPS setup](sharing.md). You can also photograph the object with the phone's camera app and transfer the photos to a desktop browser.

To continue a scan on your phone, use **Copy phone link** inside that scan on the reachable server. The link opens the exact session in the mobile browser. It uses the same account permissions as the rest of ObjectScan. Send the general `/object-scan/` address to let someone with their own server account start their own scan.

## Make a floor plan from a room scan

1. Choose **Room floor plan** when creating the scan. Use the same phone link and photo upload workflow.
2. Walk the inside perimeter and photograph each wall and adjoining corners from overlapping positions. Keep the floor-to-wall junction in view and put removable texture markers on blank surfaces if needed. Measure one unobstructed wall between its floor corners.
3. Reconstruct and rotate the mesh. Tap floor corners in perimeter order, starting with the two ends of the measured wall. The final edge closes the outline. Use **Undo last corner** to correct a pick.
4. Enter the measured wall length in millimetres and choose **Create floor plan**. ObjectScan projects the marked corners onto a floor plane, computes wall lengths and estimated area, and saves an SVG you can download. It rejects crossing outlines and corners that are too far off the floor plane.

## Map the furniture and openings

1. Open the **Furnished room map** below the saved floor plan. Choose **Mark an item** and select a type such as cabinet, countertop, appliance, sofa, door or window.
2. Mark two opposite corners on the original mesh. For furniture, pick points spanning the lower and upper extremes across the width and depth. For an opening, pick two diagonal frame corners on the same wall.
3. Choose **Add to room**. Cubbie3D projects the marks onto the scaled floor frame and estimates dimensions and position. The floor-plan SVG and cutaway 3D view use the same numbered markers. Add a separate countertop if you want it shown above the cabinets. Rotate the map to inspect different walls.
4. Enter a ceiling height if you have one. The default is an estimate from the mesh’s upper surfaces when plausible, or a 2,400 mm assumption. The list shows the source. Recalibrating the floor plan reprojects previously marked annotations.

This is a sketch of one room and one floor level. The local COLMAP worker reconstructs visible surfaces from the photos. You supply object categories and landmarks. Furniture uses approximate shapes aligned with the first wall, and openings are projected onto the closest traced wall. Furniture partly hidden from the camera and wall edges missing from the mesh can be hard to mark. Automatic object recognition, textured rendering, and import into the cabinet designer are outside this workflow. Check the measurements before ordering or fabrication.

## Scan and export a physical object

1. Create a scan. Optionally record the camera or lens and the measured distance in millimetres between two visible landmarks on the object or on a fixed reference beside it.
2. Add 8–48 distinct photos. Aim for 24–40 overlapping views from two heights. Keep the object and reference still, walk around them, use one lens, and avoid blur, changing zoom, glare, and deep shadows. Take one photo at a time with the phone's camera picker or upload a batch. Pickers vary by browser. JPEG uploads retain their embedded EXIF when used as-is. Other browser-decodable formats and oversized JPEGs are converted to JPEG and may lose EXIF. If your browser cannot decode HEIC, transfer or capture JPEG instead.
3. Choose **Reconstruct mesh**. The session continues processing if you close the page. Check **Saved scans** for the latest status. A failed job can be retried, including after adding more images.
4. Rotate the preview and select two vertices matching the measured landmarks. Apply the measured distance in mm. This sets one uniform scale and moves the bounding-box minimum to the origin. STL stores unitless numbers, so import the file into your slicer as millimetres.
5. Check the resulting bounding box, mesh warnings, and slicer preview. Compare several independent measurements against the physical object before using a scan for fit-critical work.

## What the slice supports

- Manifests record ordered photos, pixel dimensions, input source, source file modification time when supplied, ingest time, JPEG EXIF presence, optional camera notes, reference length and calibration. Original JPEG EXIF can provide camera metadata to COLMAP. The browser file picker does not supply AR poses or lens intrinsics directly.
- One worker per server runs one job at a time with up to two waiting, a 20-minute execution budget, and two configured processing threads per COLMAP stage. A server restart marks interrupted jobs for retry. Run a single Cubbie3D process per data directory.
- The server stores scans under `<database filename>.object-scans/` next to the project database, outside static assets. Browser workspace backups exclude this folder. Deleting a scan clears its photos, mesh, log and exports. Original photos can contain location metadata.
- Calibration and export reject invalid points, non-finite geometry, duplicate and degenerate triangles, including degeneracy after conversion to STL float32 coordinates. The preview reports open edges, edges shared by more than two faces, and inconsistent winding. Export can still carry these defects. The checks do not certify watertightness, detect all self-intersections, repair geometry, or establish dimensional accuracy.
- Sparse meshing is a coarse first pass. Featureless, reflective or transparent surfaces can fail, and the mesh can include the surroundings and miss surfaces. There is no segmentation, dense reconstruction, automatic scale marker detection, texturing or print-ready repair. Phone capture and absolute dimensional accuracy still need device and physical benchmarks.

## Dependency choices

| Project | Assessment |
| --- | --- |
| [COLMAP](https://github.com/colmap/colmap/blob/3.12.6/COPYING.txt) | BSD 3-Clause for COLMAP itself, with separately licensed dependencies. Cubbie3D invokes a user-installed CLI. It does not redistribute COLMAP or CGAL. |
| [Stera Capture](https://github.com/fpv-labs/stera-app) · [license](https://github.com/fpv-labs/stera-app/blob/main/LICENSE) | Apache 2.0 Flutter capture and spatial-data stack. Revisit if native ARKit/ARCore capture and poses become requirements. A Flutter app and its dependencies would expand this browser-based slice. Retain applicable license and notices and review bundled dependencies if adopting it. |
| [Open3D](https://github.com/isl-org/Open3D) · [license](https://github.com/isl-org/Open3D/blob/main/LICENSE) | MIT point-cloud and mesh toolkit. Revisit for denoising or surface repair once scans show which operations are needed. The current mesh read, checks and export use Python's standard library. |

## Verification

Run `python3 -m unittest discover -s tests -p 'object_scan_test.py' -v`. The suite exercises the HTTP handler with an injected reconstruction adapter and checks the COLMAP command contract and PLY reader separately. For a real smoke test, run the app with COLMAP configured, add an overlapping photo set, review the mesh, apply a measured reference and open the STL in a slicer. Check both iOS Safari and Android Chrome when validating capture.

## Experimental precision track

The default remains the CPU sparse pipeline. A server with CUDA-enabled COLMAP 3.12 and a compatible NVIDIA GPU can opt into the dense Delaunay pipeline:

```sh
CUBBIE3D_COLMAP=colmap CUBBIE3D_SCAN_MODE=dense python3 server/app.py
```

The profile uses higher-resolution/features for alignment, an 80% registration minimum, image undistortion, geometrically consistent PatchMatch stereo, depth fusion, and dense Delaunay meshing. The job budget is 60 minutes. GPU stereo, real image quality, processing time and memory demand have not been validated here. The existing 50,000-face and PLY format limits remain deliberate guardrails: a larger dense mesh will fail rather than silently reduce precision. Next step is full-resolution storage with a simplified interactive preview and measured local error bounds. Use separate servers/data directories (or sequentially restart) for baseline versus dense tests. A failed dense job is not automatically replaced with a sparse result.

For a more reliable scale, select and save three to twelve distinct measured pairs in the ObjectScan UI, then choose **Fit scale from 3–12 pairs**. Prefer long baselines along different axes and positions. This fits one least-squares scale; residual RMS and the worst absolute residual describe disagreement between input references, not accuracy on new measurements. Never silently drop a discrepant pair; inspect the cause and keep independent holdouts. The two-point mode is retained. The fitting tool `tools/scan_fit.py` is an experimental offline NumPy tool for explicitly selected metric XYZ plane/rim points; it reports residuals and rejects poorly covered rim arcs. It is not automatic segmentation, robust cylinder fitting or a CAD replacement.

See [benchmark protocol](../tools/objectscan_benchmark/README.md), printable STL, editable SCAD source and blank result templates. The digital model and synthetic tests are software verification only; no physical scans, CUDA reconstruction, printed coupon or fitted part have been validated.
