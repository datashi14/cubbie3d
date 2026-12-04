"""Project an ordered set of reconstructed floor corners to a measured outline."""
import math

MAX_CORNERS = 24


def subtract(a, b):
    return tuple(x - y for x, y in zip(a, b))


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def cross(a, b):
    return (a[1]*b[2] - a[2]*b[1], a[2]*b[0] - a[0]*b[2], a[0]*b[1] - a[1]*b[0])


def unit(v):
    size = math.hypot(*v)
    return tuple(x / size for x in v)


def intersects(a, b, c, d, tolerance):
    def sign(p, q, r):
        axis, offset = subtract(q, p), subtract(r, p)
        area = axis[0]*offset[1] - axis[1]*offset[0]
        threshold = tolerance * math.hypot(*axis)
        return 1 if area > threshold else -1 if area < -threshold else 0

    def between(p, q, r):
        return all(min(x, y) - tolerance <= z <= max(x, y) + tolerance for x, y, z in zip(p, q, r))

    left, right = sign(a, b, c), sign(a, b, d)
    top, bottom = sign(c, d, a), sign(c, d, b)
    return (left * right < 0 and top * bottom < 0
            or left == 0 and between(a, b, c)
            or right == 0 and between(a, b, d)
            or top == 0 and between(c, d, a)
            or bottom == 0 and between(c, d, b))


def floor_frame(vertices, corners):
    if (not isinstance(corners, list) or not 3 <= len(corners) <= MAX_CORNERS
            or any(type(i) is not int or not 0 <= i < len(vertices) for i in corners)
            or len(set(corners)) != len(corners)):
        raise ValueError(f"Mark 3 to {MAX_CORNERS} distinct floor corners in order.")
    points = [subtract(vertices[i], vertices[corners[0]]) for i in corners]
    extent = max(math.hypot(*point) for point in points)
    epsilon = extent * 1e-6
    if not extent or math.hypot(*points[1]) <= epsilon:
        raise ValueError("Choose two well-separated corners for the measured wall.")

    # Anchor the plane to the measured wall and the corner farthest from it.
    x_axis = unit(points[1])
    normals = [cross(x_axis, p) for p in points[2:]]
    normal = max(normals, key=lambda v: math.hypot(*v))
    if math.hypot(*normal) <= epsilon:
        raise ValueError("The marked corners need to enclose an area.")
    normal = unit(normal)
    if max(abs(dot(p, normal)) for p in points) > extent * 0.03:
        raise ValueError("Some points are too far from the floor plane. Mark each corner at floor level.")
    return x_axis, cross(normal, x_axis), normal, points, epsilon


def make_floor_plan(vertices, corners, first_wall_mm):
    x_axis, y_axis, _, points, epsilon = floor_frame(vertices, corners)
    extent = epsilon / 1e-6
    outline = [(dot(p, x_axis), dot(p, y_axis)) for p in points]
    edges = list(zip(outline, outline[1:] + outline[:1]))
    for i, (a, b) in enumerate(edges):
        if math.dist(a, b) <= epsilon:
            raise ValueError("Two consecutive corners are too close together.")
        for j in range(i + 2, len(edges) - (i == 0)):
            if intersects(a, b, *edges[j], epsilon):
                raise ValueError("The outline crosses itself. Mark corners in walking order.")
        # Adjacent walls may continue straight, but cannot double back along one another.
        previous = edges[i-1][0]
        back, forward = subtract(previous, a), subtract(b, a)
        if abs(back[0]*forward[1] - back[1]*forward[0]) <= epsilon * math.hypot(*forward) and dot(back, forward) > 0:
            raise ValueError("Adjacent walls overlap. Mark corners in walking order.")

    scale = first_wall_mm / math.hypot(*points[1])
    area = abs(sum(a[0]*b[1] - b[0]*a[1] for a, b in edges)) / 2
    if area <= epsilon * extent:
        raise ValueError("The marked corners need to enclose an area.")
    return {
        "corners": corners, "firstWallMm": first_wall_mm, "units": "mm",
        "outline": [[x*scale, y*scale] for x, y in outline],
        "wallsMm": [math.dist(a, b)*scale for a, b in edges],
        "areaM2": area * scale**2 / 1_000_000,
    }
