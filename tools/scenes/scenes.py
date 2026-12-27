"""Pictures for Data AI Studio, made with Blender Cycles from real draws of random numbers (seeded).
   python scenes.py NAME dark|light W H SAMPLES OUT [tall]"""
import bpy, sys, math, numpy as np
from mathutils import Vector
name, mode, W, H, spp, out = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5]), sys.argv[6]; tall = "tall" in sys.argv; D = mode == "dark"
rng = np.random.default_rng(7)
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.render.engine = "CYCLES"; C = S.cycles; C.samples = spp; C.use_denoising = True
try: C.denoiser = "OPENIMAGEDENOISE"
except Exception as e: print("den", e)
C.max_bounces = 7; C.glossy_bounces = 4; C.transmission_bounces = 6; C.caustics_reflective = C.caustics_refractive = False; C.use_adaptive_sampling = True; C.adaptive_threshold = .03
S.render.resolution_x, S.render.resolution_y, S.render.resolution_percentage = W, H, 100; S.render.image_settings.file_format = "PNG"; S.view_settings.view_transform = "AgX" if D else "Standard"; S.view_settings.look = "AgX - Medium High Contrast" if D else "None"
w = bpy.data.worlds.new("w"); S.world = w; w.use_nodes = True; bg = w.node_tree.nodes["Background"]; bg.inputs[0].default_value = (0, 0, 0, 1) if D else (1, 1, 1, 1); bg.inputs[1].default_value = 1
def mat(n, col, rough=.4, metal=0, emit=0, trans=0, alpha=1, spec=.5):
    m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]; i = b.inputs; i["Base Color"].default_value = (*col, 1); i["Roughness"].default_value = rough; i["Metallic"].default_value = metal; i["Transmission Weight"].default_value = trans; i["Alpha"].default_value = alpha
    if emit: i["Emission Color"].default_value = (*col, 1); i["Emission Strength"].default_value = emit
    return m
BLUE = (.035, .27, .85)
steel = mat("steel", (.80, .82, .85) if D else (.62, .65, .69), .16, 1); dark = mat("dark", (.018, .02, .023) if D else (.86, .87, .89), .32, .2 if D else 0); white = mat("white", (.82, .83, .85) if D else (.20, .22, .25), .38)
blue = mat("blue", BLUE, .22, .1); glow = mat("glow", (.10, .42, 1.0) if D else (.02, .22, .75), .4, 0, 9 if D else .6); glass = mat("glass", (.9, .95, 1), .02, 0, 0, 1); paper = mat("paper", (.86, .86, .85), .8); ink = mat("ink", (.02, .02, .025), .6)
floor = mat("floor", (.006, .007, .008) if D else (.93, .93, .94), .16 if D else .35)
def link(o, m=None):
    S.collection.objects.link(o)
    if m: o.data.materials.append(m) if not o.data.materials else None
    return o
def mesh(kind, m, **k):
    getattr(bpy.ops.mesh, kind)(**k); o = bpy.context.object; o.data.materials.append(m); me = o.data
    return me, o
_c = {}
def inst(kind, m, loc, scale=(1, 1, 1), rot=(0, 0, 0)):
    key = (kind, m.name)
    if key not in _c:
        if kind == "ball": me, o = mesh("primitive_uv_sphere_add", m, segments=40, ring_count=24, radius=1); [setattr(p, "use_smooth", True) for p in me.polygons]
        elif kind == "rod": me, o = mesh("primitive_cylinder_add", m, vertices=24, radius=1, depth=1); [setattr(p, "use_smooth", len(p.vertices) == 4) for p in me.polygons]
        else:
            me, o = mesh("primitive_cube_add", m, size=1)
        _c[key] = me; bpy.data.objects.remove(o)
    o = bpy.data.objects.new(kind, _c[key]); o.location = loc; o.scale = scale if hasattr(scale, "__len__") else (scale,) * 3; o.rotation_euler = rot; S.collection.objects.link(o); return o
def bevelbox(m, loc, scale, r=.02, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot); o = bpy.context.object; o.scale = scale; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); o.data.materials.append(m); b = o.modifiers.new("b", "BEVEL"); b.width = r; b.segments = 4; return o
def tube(pts, r, m):
    c = bpy.data.curves.new("c", "CURVE"); c.dimensions = "3D"; c.bevel_depth = r; c.bevel_resolution = 5; s = c.splines.new("POLY"); s.points.add(len(pts) - 1)
    for p, q in zip(s.points, pts): p.co = (*q, 1)
    c.materials.append(m); o = bpy.data.objects.new("t", c); S.collection.objects.link(o); return o
def light(loc, to, size, power, col=(1, 1, 1), sy=None):
    back = col[0] < .6
    l = bpy.data.lights.new("l", "AREA"); l.energy = power * (1 if D else .45); l.color = col; l.size = size
    if sy: l.shape = "RECTANGLE"; l.size_y = sy
    o = bpy.data.objects.new("l", l); o.location = loc; o.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat("-Z", "Y").to_euler(); S.collection.objects.link(o)
    if back: o.visible_glossy = False; o.visible_transmission = False
def cam(loc, to, lens=50, f=0, focus=None, shift=(0, 0)):
    c = bpy.data.cameras.new("c"); c.lens = lens; c.shift_x, c.shift_y = shift; o = bpy.data.objects.new("c", c); o.location = loc; o.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat("-Z", "Y").to_euler(); S.collection.objects.link(o); S.camera = o
    if f: c.dof.use_dof = True; c.dof.aperture_fstop = f; c.dof.focus_distance = (Vector(focus or to) - Vector(loc)).length
def ground(z=0, s=200):
    _, o = mesh("primitive_plane_add", floor, size=s, location=(0, 0, z))
    if not D: o.is_shadow_catcher = True; S.render.film_transparent = True
    return o

def galton():
    """A Galton board: every ball takes 14 left-or-right turns; the bins fill to a binomial, which the normal curve follows."""
    rows, r, bw = 14, .083, .92; n = 600; k = rng.binomial(rows, .5, n); cnt = np.bincount(k, minlength=rows + 1); per = 5
    for b in range(rows + 1):
        x0 = (b - rows / 2) * bw; j = 0
        for q in range(cnt[b]):
            row, c = divmod(q, per); z = r + row * r * 1.8; x = x0 + (c - 2) * 2.06 * r + (.5 if row % 2 else -.5) * r * .5 + rng.normal(0, .005); y = rng.uniform(-.035, .035)
            inst("ball", blue if False else steel, (x, y, z), r)
    peak = (cnt.max() / per) * r * 1.8; sd = math.sqrt(rows) / 2 * bw; f = lambda x: peak * math.exp(-x * x / 2 / sd ** 2)
    xs = np.linspace(-(rows / 2 + .5) * bw, (rows / 2 + .5) * bw, 200); tube([(x, -.17, f(x) + .16) for x in xs], .028, glow)
    top = peak + .9
    for b in range(rows + 2): inst("box", dark if D else white, ((b - rows / 2 - .5) * bw, 0, (peak + .35) / 2), (.03, .32, peak + .35))
    for i in range(rows):
        for j in range(-1, rows + 2):
            x = (j - rows / 2) * bw + (0 if i % 2 else .5 * bw); z = top + i * .60
            if abs(x) < (rows / 2 + .6) * bw: inst("rod", steel, (x, .02, z), (.05, .05, .34), (math.pi / 2, 0, 0))
    for q in range(34):
        i = rng.integers(0, rows); j = rng.binomial(i + 1, .5); x = (j - (i + 1) / 2) * bw + rng.normal(0, .1); inst("ball", steel if q % 6 else blue, (x, -.02, top + (rows - i) * .60 - .28 + rng.uniform(-.1, .1)), r)
    bevelbox(dark, (0, .24, 6.5), ((rows + 2) * bw, .1, 14), .02); bevelbox(dark, (0, .05, -.06), ((rows + 2) * bw, .5, .12), .02); ground(-.12)
    light((-7, -5, 9), (0, 0, 3), 1.2, 900, (.80, .89, 1), 9); light((8, -4, 5), (0, 0, 2), 1, 260, (1, .96, .9), 8); light((0, -9, 1.2), (0, 0, 1), 7, 130, (1, 1, 1), .8); light((3, -3, 13), (0, 0, 5), 4, 380)
    if tall: cam((-5.0, -13.0, 4.8), (.35, 0, .55), 44, 2.8, (0, -.2, 2.4))
    else: cam((-7.0, -11.6, 4.2), (-3.0, 0, 1.75), 37, 2.4, (0, -.2, 2.6))
def scatter():
    n = 900; x = rng.normal(0, 1.9, n); y = rng.normal(0, 1.5, n); z = 1.0 + .75 * x + rng.normal(0, .75, n) + 2.6
    for a, b, c in zip(x, y, z): d = abs(c - 3.6 - .75 * a); inst("ball", blue if (a > 1.1 and d < .7) else steel if rng.random() < .75 else white, (a * 1.5, b, max(c, .1)), .085 + .05 * rng.random())
    for i in range(-14, 15): inst("rod", dark if D else white, (i * .8, 0, .0), (.008, .008, 24), (math.pi / 2, 0, 0)); inst("rod", dark if D else white, (0, i * .8, .0), (.008, .008, 24), (0, math.pi / 2, 0))
    ground(-.01); light((-6, -6, 9), (0, 0, 3), 5, 900, (.85, .92, 1)); light((7, 3, 6), (0, 0, 3), 3, 900, (1, .95, .9)); light((0, 7, 2), (0, 0, 3), 6, 260, (.4, .65, 1)); cam((-3.4, -10.5, 4.6), (-1.6, 0, 3.0), 38, 2.2, (.4, -.6, 3.4))
def regression():
    n = 70; x = rng.uniform(-4.6, 4.6, n); y = rng.uniform(-1.6, 1.6, n); f = lambda a: 2.9 + .42 * a; z = f(x) + rng.normal(0, .72, n)
    for a, b, c in zip(x, y, z): inst("ball", steel, (a, b, c), .13); m = f(a); inst("rod", glow if abs(c - m) > 1.1 else white, (a, b, (c + m) / 2), (.012, .012, abs(c - m)))
    ang = -math.atan(.42); bevelbox(mat('pane', (.05, .22, .6), .1, 0, .22 if D else 0, 0, .30 if D else .16), (0, 0, 2.9), (11, 3.9, .03), .005, (0, ang, 0))
    for s in (-1.95, 1.95): tube([(-5.0, s, f(-5.0)), (5.0, s, f(5.0))], .022, glow)
    ground(0); light((-6, -6, 9), (0, 0, 3), 5, 950, (.85, .92, 1)); light((7, 2, 7), (0, 0, 3), 3, 800, (1, .95, .9)); light((0, 8, 3), (0, 0, 3), 7, 300, (.5, .7, 1)); cam((-4.4, -10.6, 5.0), (-1.7, 0, 2.7), 38, 2.8, (.3, -.8, 3))
def columns():
    g = 30; p = np.vstack([rng.multivariate_normal([-3, .5], [[5, 1.5], [1.5, 6]], 9000), rng.multivariate_normal([6, 3], [[4, -1], [-1, 5]], 5500)]); h, _, _ = np.histogram2d(p[:, 0], p[:, 1], bins=g, range=[[-13, 13], [-11, 11]]); h = h / h.max() * 4.6; q = np.quantile(h, .985)
    for i in range(g):
        for j in range(g): v = h[i, j] + .05; inst("box", blue if h[i, j] > q else (steel if False else (white if D else dark)), ((i - g / 2) * .42, (j - g / 2) * .42, v / 2), (.36, .36, v))
    ground(-.01); light((-8, -3, 9), (0, 0, 1), 3, 1100, (.86, .92, 1)); light((8, 5, 5), (0, 0, 1), 2, 900, (1, .95, .9)); cam((-6.4, -11, 6.4), (-2.1, 0, 1.2), 40, 2.8, (.4, -1.5, 2))
def panels():
    def plate(x, y, k):
        W0, H0 = 2.5, 3.3; bevelbox(glass, (x, y, H0 / 2), (W0, .05, H0), .01); [tube([(x + a, y - .02, 0), (x + a, y - .02, H0)], .008, steel) for a in (-W0 / 2, W0 / 2)]; tube([(x - W0 / 2, y - .02, H0), (x + W0 / 2, y - .02, H0)], .008, steel); z0 = .45; X = np.linspace(-1, 1, 26); yy = y - .05
        if k == 0: tube([(x + a, yy, 1.3 + .7 * a + .16 * math.sin(7 * a) + rng.normal(0, .05)) for a in X], .022, glow)
        if k == 1: [inst("box", white if i != 5 else blue, (x - .95 + i * .27, yy, z0 + v / 2), (.17, .05, v)) for i, v in enumerate([.5, .8, 1.1, 1.45, 1.8, 2.3, 1.5, .9])]
        if k == 2: [inst("ball", steel, (x + a, yy, 1.6 + .75 * a + e), .045) for a, e in zip(rng.uniform(-1, 1, 55), rng.normal(0, .3, 55))]
        if k == 3: tube([(x + a * 1.05, yy, z0 + 2.1 * math.exp(-a * a * 6)) for a in np.linspace(-1, 1, 70)], .022, glow)
        if k == 4: [(tube([(x + c - .28, yy, z0 + .5 + i * .42), (x + c + .28, yy, z0 + .5 + i * .42)], .012, white), inst("ball", blue if i == 2 else steel, (x + c, yy, z0 + .5 + i * .42), .06)) for i, c in enumerate([-.4, .1, .55, -.1, .25])]
        tube([(x - 1.08, yy, z0), (x + 1.08, yy, z0)], .010, white); tube([(x - 1.08, yy, z0), (x - 1.08, yy, 2.95)], .010, white)
    for i in range(5): plate(-3.6 + i * 2.35, -1.6 + i * 1.5, i)
    ground(0); light((-6, -6, 8), (0, 0, 1), 5, 700, (.86, .92, 1)); light((7, -2, 6), (0, 0, 1), 3, 700, (1, .95, .9)); light((0, 10, 5), (0, 0, 2), 9, 420, (.5, .7, 1), 1.2); cam((-6.6, -8.6, 2.6), (-3.9, 0, 1.75), 36, 3.6, (-1.2, -.2, 1.6))
def sheets():
    for i in range(16): bevelbox(paper, (rng.normal(0, .05), rng.normal(0, .05), .02 + i * .045), (4.2, 5.94, .035), .004, (0, 0, rng.normal(0, .035)))
    z = .02 + 16 * .045; bevelbox(paper, (0, 0, z), (4.2, 5.94, .02), .003, (0, 0, .03)); t = z + .013
    R = lambda a, b: (a * math.cos(.03) - b * math.sin(.03), a * math.sin(.03) + b * math.cos(.03))
    def bar(a, b, w0, h0, m=ink, zz=.004): X, Y = R(a, b); inst("box", m, (X, Y, t + zz / 2), (w0, h0, zz), (0, 0, .03))
    bar(0, 2.45, 2.2, .13); [bar(-.02 + (0 if i < 3 else -.55), 2.05 - i * .15, 3.3 if i < 3 else 2.2, .035) for i in range(4)]
    X = np.linspace(-1.55, 1.55, 60); s = np.cumsum(rng.normal(.03, .1, 60)); s = (s - s.min()) / (s.max() - s.min()); tube([(*R(a, -.55 + 1.5 * v), t + .02) for a, v in zip(X, s)], .022, blue); bar(0, -.68, 3.3, .02); bar(-1.64, .15, .02, 1.7)
    [bar(-.0 + (0 if i % 4 != 3 else -.7), -1.0 - i * .15, 3.3 if i % 4 != 3 else 1.9, .035) for i in range(11)]
    ground(0); light((-5, 4, 6), (0, 0, 0), 2, 520, (.9, .94, 1), 5); light((6, -2, 3), (0, 0, 0), 2, 260, (1, .95, .9)); cam((-3.9, -5.8, 4.3), (-1.0, .1, .5), 42, 2.0, (.2, -.2, .75))
def series():
    for k in range(13):
        n = 170; e = rng.normal(0, 1, n); a = np.zeros(n)
        for i in range(1, n): a[i] = .93 * a[i - 1] + e[i] * .34
        a = np.convolve(a, np.ones(5) / 5, "same"); X = np.linspace(-7, 7, n); y = k * .85 - 3; v = 1.15 + .38 * a + .5 * np.sin(X * .7 + k * .35)
        v = np.clip(v, .06, None); vs = [(x, y, 0) for x in X] + [(x, y, h) for x, h in zip(X, v)]; me = bpy.data.meshes.new("r"); me.from_pydata(vs, [], [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)]); o = bpy.data.objects.new("r", me); me.materials.append(dark); S.collection.objects.link(o); tube([(x, y, h) for x, h in zip(X, v)], .02 if k != 3 else .032, glow if k == 3 else (steel if D else white))
    ground(-.01); light((-6, -5, 8), (0, 0, 1), 4, 800, (.86, .92, 1)); light((7, 3, 6), (0, 0, 1), 3, 900, (1, .95, .9)); cam((-4.6, -10, 4.4), (-1.5, 0, .9), 40, 2.8, (0, -.6, 1.4))
def dice():
    P = {1: [(0, 0)], 2: [(-1, -1), (1, 1)], 3: [(-1, -1), (0, 0), (1, 1)], 4: [(-1, -1), (1, 1), (-1, 1), (1, -1)], 5: [(-1, -1), (1, 1), (-1, 1), (1, -1), (0, 0)], 6: [(-1, -1), (-1, 0), (-1, 1), (1, -1), (1, 0), (1, 1)]}; from mathutils import Euler, Matrix
    ivory = mat("ivory", (.80, .80, .79), .22); F = [((0, 0, 1), 1), ((0, 0, -1), 6), ((1, 0, 0), 3), ((-1, 0, 0), 4), ((0, 1, 0), 2), ((0, -1, 0), 5)]
    def die(loc, eul, m):
        o = bevelbox(m, loc, (1, 1, 1), .13, eul); M = Matrix.Translation(loc) @ Euler(eul).to_matrix().to_4x4()
        for nrm, k in F:
            nv = Vector(nrm); u = nv.orthogonal().normalized(); v = nv.cross(u); q = nv.to_track_quat("Z", "Y")
            for a, b in P[k]: p = M @ (nv * .498 + u * a * .25 + v * b * .25); inst("ball", ink if m is ivory else paper, p, (.088, .088, .014), (M.to_quaternion() @ q).to_euler())
    H9 = math.pi / 2
    for (x, y, z, r, a, b) in [(-1.7, -.5, .5, .5, 0, 0), (-.2, .5, .5, 1.1, 1, 0), (1.2, -.6, .5, .2, 0, 1), (2.6, .6, .5, .8, 2, 0), (5.6, 1.6, .5, .45, 0, 3), (4.1, -.4, .5, .3, 1, 1), (-3.2, 1.3, .5, .9, 1, 2), (1.6, 2.3, .5, .15, 3, 0)]: die((x, y, z), (a * H9, b * H9, r), blue if (x, y) == (1.2, -.6) else ivory)
    die((.3, -.9, 2.75), (.6, .5, .3), ivory); die((3.4, .4, 2.8), (1.0, .2, .8), ivory)
    ground(0); light((-5, -4, 7), (0, 0, 1), 3, 620, (.88, .93, 1)); light((6, 1, 5), (0, 0, 1), 2, 520, (1, .95, .9)); light((0, 6, 2), (0, 0, 1), 6, 160, (.4, .65, 1)); cam((-3.9, -8.2, 3.0), (-.6, 0, 1.25), 42, 2.4, (.4, -.6, 1))
globals()[name](); S.render.filepath = out; bpy.ops.render.render(write_still=True)
