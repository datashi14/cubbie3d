"""Fit simple labelled solids and wall openings to selections on a room mesh."""
import math

if __package__:
    from .scan_floor_plan import dot, floor_frame, subtract
else:
    from scan_floor_plan import dot, floor_frame, subtract

OPENINGS = ("door", "window")
ITEMS = ("cabinet", "countertop", "appliance", "table", "chair", "sofa", "bed", "storage", "other")
MAX_ITEMS = 60


def opening_bounds(points, walls, height, kind):
    def coordinates(a, b, p):
        u = subtract(b, a)
        v = subtract((p[0], p[2]), a)
        length = math.hypot(*u)
        distance = dot(u, v) / length
        along = min(length, max(0, distance))
        nearest = (a[0] + u[0]*along/length, a[1] + u[1]*along/length)
        return along, math.dist(nearest, (p[0], p[2]))

    candidates = []
    for index, (a, b) in enumerate(walls):
        (s0, d0), (s1, d1) = [coordinates(a, b, p) for p in points]
        candidates.append((max(d0, d1), index, min(s0, s1), max(s0, s1)))
    distance, wall, start, end = min(candidates)
    if distance > 300:
        raise ValueError("Mark two opposite corners of an opening on the same wall.")
    bottom, top = sorted(p[1] for p in points)
    bottom = 0 if kind == "door" else max(0, bottom)
    if end - start < 50 or top - bottom < 100:
        raise ValueError("Choose opposite corners of the opening to capture its width and height.")
    if top > height:
        raise ValueError("The opening reaches above the room height. Check the points or adjust the height.")
    return {"wall": wall, "alongMm": [start, end], "bottomMm": bottom,
            "widthMm": end - start, "heightMm": top - bottom}


def furniture_bounds(points, outline):
    low = [min(p[i] for p in points) for i in range(3)]
    high = [max(p[i] for p in points) for i in range(3)]
    for i, axis in ((0, 0), (2, 1)):
        floor_min = min(p[axis] for p in outline)
        floor_max = max(p[axis] for p in outline)
        low[i] = max(low[i], floor_min)
        high[i] = min(high[i], floor_max)
    low[1] = max(low[1], 0)
    width, height, depth = subtract(high, low)
    if width < 30 or depth < 30 or height < 10:
        raise ValueError("Mark opposite lower and upper corners that span the item’s width, depth, and height.")
    return {"originMm": low, "widthMm": width, "heightMm": height, "depthMm": depth}


def room_map(vertices, plan, annotations, height_override=None):
    x_axis, z_axis, normal, points, _ = floor_frame(vertices, plan["corners"])
    centre = vertices[plan["corners"][0]]
    scale = plan["firstWallMm"] / math.hypot(*points[1])
    heights = [dot(subtract(v, centre), normal)*scale for v in vertices]
    above = sum(h > 75 for h in heights)
    below = sum(h < -75 for h in heights)
    up = -1 if below > above else 1
    heights = sorted(up*h for h in heights)
    estimate = heights[round((len(heights) - 1)*.95)]
    plausible = 1800 <= estimate <= 12000
    height = height_override or (round(estimate / 50)*50 if plausible else 2400)
    source = "entered" if height_override else "mesh" if plausible else "assumed"
    outline = plan["outline"]
    walls = list(zip(outline, outline[1:] + outline[:1]))

    items = []
    for item in annotations:
        points_mm = []
        for i in item["vertices"]:
            p = subtract(vertices[i], centre)
            points_mm.append([dot(p, x_axis)*scale, dot(p, normal)*scale*up, dot(p, z_axis)*scale])
        try:
            if item["kind"] in OPENINGS:
                bounds = opening_bounds(points_mm, walls, height, item["kind"])
            else:
                bounds = furniture_bounds(points_mm, outline)
            items.append({**item, **bounds})
        except ValueError as error:
            items.append({**item, "error": str(error)})
    return {"heightMm": height, "heightSource": source, "items": items}
