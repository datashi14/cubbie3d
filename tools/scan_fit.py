"""Experimental metric feature fitting on explicitly selected mesh-ROI points.

Optional NumPy dependency. CLI takes a JSON array of [x,y,z] coordinates in mm.
Do not fit a whole scene or use the fit to fabricate without independent checks.
"""
import argparse
import json
import math
import numpy as np


def points_array(points, minimum):
    p = np.asarray(points, dtype=float)
    if p.ndim != 2 or p.shape[1] != 3 or len(p) < minimum or not np.isfinite(p).all():
        raise ValueError(f"Supply at least {minimum} finite xyz points.")
    return np.unique(p, axis=0)


def plane_fit(points):
    p = points_array(points, 6)
    if len(p) < 6:
        raise ValueError("Need six distinct surface points.")
    center = p.mean(axis=0)
    _, singular, vh = np.linalg.svd(p-center, full_matrices=False)
    if singular[1] <= singular[0]*1e-3 or singular[0] <= 0:
        raise ValueError("Plane region is nearly collinear.")
    normal = vh[-1]
    distances = (p-center) @ normal
    return {"kind": "plane", "pointMm": center.tolist(), "normal": normal.tolist(),
            "rmsMm": float(np.sqrt(np.mean(distances**2))),
            "maxAbsMm": float(np.max(np.abs(distances))),
            "count": len(p)}


def circle_fit(points):
    """Fit a circle on an approximately planar rim, not a cylinder sidewall."""
    p = points_array(points, 12)
    if len(p) < 12:
        raise ValueError("Need twelve distinct rim points.")
    origin = p.mean(axis=0)
    _, singular, vh = np.linalg.svd(p-origin, full_matrices=False)
    if singular[0] <= 0 or singular[1] <= singular[0]*0.01:
        raise ValueError("Rim is nearly collinear.")
    basis = vh[:2]
    xy = (p-origin) @ basis.T
    x, y = xy.T
    a, b, c = np.linalg.lstsq(np.column_stack((2*x, 2*y, np.ones(len(p)))),
                                x*x+y*y, rcond=None)[0]
    center = np.array([a,b])
    distances = np.linalg.norm(xy-center, axis=1)
    radius = float(distances.mean())
    angles = np.sort(np.arctan2(y-b, x-a))
    gap = np.diff(np.r_[angles, angles[0]+2*np.pi]).max()
    if gap > np.pi/2:
        raise ValueError("Rim coverage insufficient: largest angular gap exceeds 90 degrees.")
    errors = distances-radius
    axial = (p-origin) @ vh[-1]
    return {"kind": "circle", "diameterMm": 2*radius,
            "centerMm": (origin + center @ basis).tolist(), "normal": vh[-1].tolist(),
            "radialRmsMm": float(np.sqrt(np.mean(errors**2))),
            "radialMaxAbsMm": float(np.max(np.abs(errors))),
            "planeRmsMm": float(np.sqrt(np.mean(axial**2))),
            "maxAngularGapDeg": float(math.degrees(gap)), "count": len(p)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("kind", choices=["plane","circle"])
    parser.add_argument("points", help="JSON file containing selected metric xyz points")
    args = parser.parse_args()
    with open(args.points) as stream:
        points = json.load(stream)
    print(json.dumps((plane_fit if args.kind == "plane" else circle_fit)(points), indent=2, allow_nan=False))
