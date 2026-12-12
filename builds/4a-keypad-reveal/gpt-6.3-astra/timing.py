"""Frame times shared by Blender, the caption pass and the 48 kHz mix."""

KEY_FRAMES = (81, 104, 127)
TICKS = (163, 168, 172, 175, 178, 181, 185, 191, 201, 207, 219, 223, 228)
DEGREES_PER_TICK = 12
LANDING = 361


def dial_steps(frame):
    # Finish each step at the metallic attack, reversing for the last three.
    total = 0
    for j, hit in enumerate(TICKS):
        t = min(1, max(0, (frame - hit + 2.25) / 2.25))
        total += (1 if j < 10 else -1) * t * t * (3 - 2 * t)
    return total
