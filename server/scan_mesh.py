"""COLMAP triangle meshes and Cubbie3D's binary STL export."""
import math
import re
import struct
from collections import defaultdict

VERTEX = struct.Struct("<3f")
PLY_FACE = struct.Struct("<B3i")
STL_FACE = struct.Struct("<12fH")
MAX_FACES = 50_000
PLY_HEADER = re.compile(
    rb"ply\r?\nformat binary_little_endian 1\.0\r?\n"
    rb"element vertex (\d+)\r?\nproperty float x\r?\nproperty float y\r?\nproperty float z\r?\n"
    rb"element face (\d+)\r?\nproperty list uchar int vertex_index\r?\nend_header\r?\n"
)


def read_colmap_mesh(path):
    """Read the binary mesh layout written by COLMAP's Delaunay mesher."""
    with path.open("rb") as stream:
        header = PLY_HEADER.match(stream.read(512))
        if not header:
            raise ValueError("COLMAP wrote an unsupported mesh format.")
        vertex_count, face_count = map(int, header.groups())
        if not 0 < face_count <= MAX_FACES or vertex_count > MAX_FACES * 3:
            raise ValueError("COLMAP produced an empty mesh or exceeded the 50,000 triangle limit.")
        stream.seek(header.end())
        vertex_bytes = stream.read(vertex_count * VERTEX.size)
        face_bytes = stream.read(face_count * PLY_FACE.size + 1)
    if len(vertex_bytes) != vertex_count * VERTEX.size or len(face_bytes) != face_count * PLY_FACE.size:
        raise ValueError("COLMAP wrote an incomplete mesh.")
    vertices = list(VERTEX.iter_unpack(vertex_bytes))
    faces = []
    used = {}
    for count, *indices in PLY_FACE.iter_unpack(face_bytes):
        if count != 3 or any(i < 0 or i >= vertex_count for i in indices):
            raise ValueError("COLMAP wrote invalid triangle indices.")
        # COLMAP can leave unused vertices when it removes long triangles.
        faces.append([used.setdefault(i, len(used)) for i in indices])
    vertices = [vertices[i] for i in used]
    return {"vertices": vertices, "faces": faces}


def triangle_normal(a, b, c):
    u, v = [q - p for p, q in zip(a, b)], [q - p for p, q in zip(a, c)]
    cross = (u[1]*v[2] - u[2]*v[1], u[2]*v[0] - u[0]*v[2], u[0]*v[1] - u[1]*v[0])
    area = math.hypot(*cross)
    if area == 0 or not math.isfinite(area):
        raise ValueError("The mesh contains a degenerate triangle.")
    return tuple(component / area for component in cross)


def inspect_mesh(vertices, faces):
    if not faces or any(not math.isfinite(value) for v in vertices for value in v):
        raise ValueError("The mesh must contain triangles and finite coordinates.")
    unique = set()
    edges = defaultdict(list)
    for a, b, c in faces:
        points = (vertices[a], vertices[b], vertices[c])
        triangle_normal(*points)
        key = frozenset(points)
        if key in unique:
            raise ValueError("The mesh contains a duplicate triangle.")
        unique.add(key)
        for start, end in zip(points, (points[1], points[2], points[0])):
            edges[tuple(sorted((start, end)))].append(start < end)
    return {
        "triangles": len(faces),
        "boundaryEdges": sum(len(sides) == 1 for sides in edges.values()),
        "nonManifoldEdges": sum(len(sides) > 2 for sides in edges.values()),
        "windingConflicts": sum(len(sides) == 2 and sides[0] == sides[1] for sides in edges.values()),
        "dimensions": [max(axis) - min(axis) for axis in zip(*vertices)],
    }


def calibrated_stl(mesh, endpoints, length_mm):
    vertices, faces = mesh["vertices"], mesh["faces"]
    if (not isinstance(endpoints, list) or len(endpoints) != 2
            or any(type(i) is not int or not 0 <= i < len(vertices) for i in endpoints)):
        raise ValueError("Select two valid mesh vertices.")
    a, b = (vertices[i] for i in endpoints)
    distance = math.dist(a, b)
    if distance <= math.hypot(*mesh["validation"]["dimensions"]) * 1e-6:
        raise ValueError("Select two distinct, well-separated reference points.")
    scale = length_mm / distance
    return scaled_stl(mesh, scale)


def scaled_stl(mesh, scale):
    vertices, faces = mesh["vertices"], mesh["faces"]
    origin = [min(axis) for axis in zip(*vertices)]
    try:
        # Validate the actual float32 coordinates the slicer will receive.
        scaled = [VERTEX.unpack(VERTEX.pack(*((v - o) * scale for v, o in zip(point, origin))))
                  for point in vertices]
    except (OverflowError, struct.error):
        raise ValueError("The calibrated mesh exceeds the STL coordinate range.") from None
    validation = inspect_mesh(scaled, faces)
    output = bytearray(b"Cubbie3D ObjectScan | coordinates in millimetres".ljust(80, b" "))
    output.extend(struct.pack("<I", len(faces)))
    for a, b, c in faces:
        p, q, r = scaled[a], scaled[b], scaled[c]
        output.extend(STL_FACE.pack(*triangle_normal(p, q, r), *p, *q, *r, 0))
    return output, scale, validation

def multi_reference_stl(mesh, references):
    """Fit one similarity scale from independent known lengths; report residuals.
    This is not a deformation correction or a dimensional accuracy certificate.
    """
    if not isinstance(references, list) or not 3 <= len(references) <= 12:
        raise ValueError("Provide 3 to 12 measured reference pairs.")
    vertices = mesh["vertices"]
    minimum = math.hypot(*mesh["validation"]["dimensions"]) * 1e-6
    distances, lengths, seen = [], [], set()
    for reference in references:
        if not isinstance(reference, dict):
            raise ValueError("Invalid reference pair.")
        pair, length = reference.get("vertices"), reference.get("lengthMm")
        if (not isinstance(pair, list) or len(pair) != 2 or
                any(type(i) is not int or not 0 <= i < len(vertices) for i in pair) or
                type(length) not in (int, float) or not 0.1 <= length <= 100_000):
            raise ValueError("Invalid reference pair or length.")
        key = tuple(sorted(pair))
        distance = math.dist(*(vertices[i] for i in pair))
        if key in seen or distance <= minimum:
            raise ValueError("Choose distinct, well-separated reference pairs.")
        seen.add(key)
        distances.append(distance)
        lengths.append(length)
    # Least squares through zero in physical millimetres.
    scale = math.fsum(d*l for d, l in zip(distances, lengths)) / math.fsum(d*d for d in distances)
    residuals = [scale*d-l for d, l in zip(distances, lengths)]
    diagnostics = {
        "residualsMm": residuals,
        "rmsMm": math.sqrt(math.fsum(r*r for r in residuals) / len(residuals)),
        "maxAbsMm": max(map(abs, residuals)),
        "individualScales": [l/d for d, l in zip(distances, lengths)],
    }
    output, _, validation = scaled_stl(mesh, scale)
    return output, scale, validation, diagnostics
