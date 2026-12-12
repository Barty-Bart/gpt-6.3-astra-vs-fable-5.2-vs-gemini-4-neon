# Separate schooling fish with translucent-looking fins and irregular bands.
exec(open("models.py").read().split("for tag in sys.argv")[0])
clear()
rig((0.86, 0.94, 1), 0.89)
s.render.resolution_x = 570
gold = mat("scales", (0.96, 0.192, 0.017), 0.39, bump=0.022)
fin = mat("fins", (0.98, 0.375, 0.045), 0.56, bump=0.016)
n = 64
for i in range(14):
    clear()
    rig((0.81, 0.96, 1), 0.83)
    a = sin(i * 2 * pi / 14)

    def point(x, u):
        w = sin(x * pi) ** 0.65
        return (2 * x - 1, 0.398 * w * sin(u) + a * 0.39 * (1 - x) ** 3, 0.603 * w * cos(u))

    o = grid([point(j / 68, k * 2 * pi / n) for j in range(69) for k in range(n)], n, gold, True)
    o.data.materials.append(white)
    o.data.materials.append(black)
    for p in o.data.polygons:
        x = p.index // n / 68 + 0.032 * sin(p.index % 64 * 0.196)
        d = min(abs(x - k) for k in [0.21, 0.5, 0.806])
        p.material_index = 1 if d < 0.054 else 2 if d < 0.072 else 0
    for k in [-1, 1]:
        ell((0.762, 0.229 * k, 0.073), (0.085, 0.051, 0.085), black)
        ell((-0.07, 0.439 * k, -0.11), (0.337, 0.06, 0.171), fin, (0, -0.37, k * (0.31 + 0.2 * a)))
    ell((0.025, 0, 0.525), (0.612, 0.071, 0.143), gold)
    ell((-1.181, 0.56 * a, 0), (0.374, 0.056, 0.392), fin, (0, 0, -a * 0.45))
    for j in range(27):
        line([(-0.95, 0.39 * a, 0), (-1.454, 0.698 * a, (j - 13) * 0.022)], gold, 0.005)
    shoot("reef", i, (-6.6, -4 + 0.58 * a, 1.4), (-0.1, 0, 0), 2.83, 0.81)
