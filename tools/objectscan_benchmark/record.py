"""Record one ObjectScan benchmark run; no physical data is fabricated."""
import argparse
import collections
import csv
import hashlib
import json
import math
from pathlib import Path
import statistics
import struct


def mesh_checks(path):
    raw = Path(path).read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    if len(raw) >= 84 and 84+50*struct.unpack_from("<I", raw, 80)[0] == len(raw):
        triangles = [tuple(tuple(row[i:i+3]) for i in (3,6,9))
                     for row in struct.iter_unpack("<12fH", raw[84:])]
    else:
        points = [tuple(map(float, line.split()[1:])) for line in raw.decode("ascii").splitlines()
                  if line.strip().startswith("vertex ")]
        if not points or len(points)%3 or any(len(p)!=3 for p in points):
            raise ValueError("Unsupported or incomplete STL")
        triangles = [tuple(points[i:i+3]) for i in range(0,len(points),3)]
    if not triangles or any(not math.isfinite(x) for t in triangles for p in t for x in p):
        raise ValueError("Empty or nonfinite STL")
    edges, unique, vertex_faces = collections.defaultdict(list), set(), collections.defaultdict(list)
    duplicate = degenerate = 0
    volume = 0.
    parent = list(range(len(triangles)))
    def root(i):
        while i != parent[i]:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    def join(a,b):
        parent[root(a)] = root(b)
    for i,t in enumerate(triangles):
        a,b,c = t
        u,v = [q-p for p,q in zip(a,b)], [q-p for p,q in zip(a,c)]
        cross = (u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0])
        degenerate += math.hypot(*cross) == 0
        key = tuple(sorted(t))
        duplicate += key in unique
        unique.add(key)
        volume += sum(x*y for x,y in zip(a,cross))/6
        for p,q in [(a,b),(b,c),(c,a)]:
            edge = tuple(sorted((p,q)))
            if edges[edge]:
                join(i,edges[edge][0][0])
            edges[edge].append((i,p<q))
        for p in t:
            vertex_faces[p].append(i)
    points = list(vertex_faces)
    return {"sha256":digest, "faces":len(triangles), "vertices":len(points),
            "bbox_mm":[max(a)-min(a) for a in zip(*points)],
            "duplicate_faces":duplicate,"degenerate_faces":degenerate,
            "boundary_edges":sum(len(v)==1 for v in edges.values()),
            "nonmanifold_edges":sum(len(v)>2 for v in edges.values()),
            "winding_conflicts":sum(len(v)==2 and v[0][1]==v[1][1] for v in edges.values()),
            "edge_components":len({root(i) for i in range(len(triangles))}),
            "signed_volume_mm3":volume,
            "self_intersections":"not checked automatically",
            "vertex_manifoldness":"not checked automatically"}


def dimensional_checks(truth_path, measured_path):
    with open(truth_path, newline="") as f:
        truth = list(csv.DictReader(f))
    with open(measured_path, newline="") as f:
        measurements = list(csv.DictReader(f))
    found = {r["feature"]:r for r in measurements}
    if len(found)!=len(measurements) or len({r["feature"] for r in truth})!=len(truth):
        raise ValueError("Duplicate feature IDs")
    result = []
    for ref in truth:
        item = {"feature":ref["feature"],"role":ref["role"]}
        scan = found.get(ref["feature"],{})
        if not all(ref.get(k) for k in ("reading1_mm","reading2_mm","reading3_mm","instrument_bound_mm")) or not scan.get("scan_mm") or not scan.get("pick_bound_mm"):
            result.append({**item,"status":"missing"})
            continue
        readings = [float(ref[k]) for k in ("reading1_mm","reading2_mm","reading3_mm")]
        actual = statistics.mean(readings)
        predicted = float(scan["scan_mm"])
        instrument_bound = float(ref["instrument_bound_mm"])
        pick_bound = float(scan["pick_bound_mm"])
        if not all(math.isfinite(v) for v in [*readings,predicted,instrument_bound,pick_bound]) or min(instrument_bound,pick_bound)<0:
            raise ValueError("Invalid measurement")
        # Conservative guard band, not a formal uncertainty budget.
        bound = instrument_bound + (max(readings)-min(readings))/2 + pick_bound
        result.append({**item,"physical_mm":actual,"scan_mm":predicted,"error_mm":predicted-actual,
                       "guard_band_mm":bound,"method":scan.get("method",""),"status":"recorded"})
    return result


TARGETS = {"room_layout":10,"cabinet_concept":3,"cabinet_cut":1,"jig":.5,"dust_adapter":.3,"fitted_part":.2,"precision":.1}


def report(meta, checks, dimensions):
    held = [d for d in dimensions if d["role"]=="holdout"]
    valid = [d for d in held if d["status"]=="recorded"]
    scores = {}
    for name,tolerance in TARGETS.items():
        if not held or len(valid)!=len(held):
            status="incomplete"
        elif any(abs(d["error_mm"])-d["guard_band_mm"]>tolerance for d in valid):
            status="fail"
        elif any(abs(d["error_mm"])+d["guard_band_mm"]>tolerance for d in valid):
            status="inconclusive"
        else:
            status="dimensional_pass_only"
        scores[name]={"limit_mm":tolerance,"status":status}
    return {"metadata":meta,"mesh":checks,"dimensions":dimensions,"targets":scores,
            "holdout_mae_mm":statistics.mean(abs(d["error_mm"]) for d in valid) if valid else None,
            "physical_test_claim":"Recorded inputs only; not automatically certified."}


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--metadata",required=True)
    p.add_argument("--truth")
    p.add_argument("--measurements")
    p.add_argument("--stl")
    p.add_argument("--output",required=True)
    a=p.parse_args()
    meta=json.loads(Path(a.metadata).read_text())
    if meta.get("status")=="ready" and not all([a.truth,a.measurements,a.stl]):
        p.error("Ready runs require truth, measurements and STL")
    if not meta.get("run_id") or meta.get("status") not in ("ready","failed","timeout","capture_failed"):
        p.error("Record run_id and valid status")
    result=report(meta,mesh_checks(a.stl) if a.stl else None,
                  dimensional_checks(a.truth,a.measurements) if a.truth and a.measurements else [])
    with open(a.output,"x") as f:
        json.dump(result,f,indent=2,allow_nan=False)
    print(a.output)


if __name__=="__main__":
    main()
