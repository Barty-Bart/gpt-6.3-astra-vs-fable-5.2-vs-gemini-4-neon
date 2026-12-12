from kokoro_onnx import Kokoro
import numpy as np, subprocess

# Original performance in a stock voice. Cue boundaries include natural breath room.
cues = [
    (1.09, 5.04, "Today, we're launching G P T six point three Astra."),
    (5.74, 9.08, "Built for your hardest projects across professional work and coding."),
    (11.36, 13.22, "It's our best visual model ever."),
    (15.04, 19.36, "In fact, everything you'll see was created by G P T six point three Astra,"),
    (19.46, 21.9, "using code and animation software."),
    (24.39, 29.64, "G P T six point three Astra excels at solving complex problems for businesses."),
    (29.85, 32.92, "From law, to finance, to data science."),
    (33.4, 36.98, "It's better at keeping track of important details over long projects,"),
    (37.36, 40.11, "and connecting information across different sources."),
    (40.87, 43.09, "It's also our best coding model ever,"),
    (43.26, 46.16, "especially for code migration and front end development."),
    (46.77, 51.79, "Creating websites and apps that are as stylistically creative as they are functional."),
    (52.19, 53.86, "And for the first time ever,"),
    (54.08, 57.5, "the model is able to perceive motion and sound natively."),
    (58.74, 59.93, "Simultaneously."),
    (62.03, 64.57, "Capturing what words alone can miss."),
    (68.76, 73.49, "Its multimodal capabilities, combined with advances in coding and computer use,"),
    (75.07, 79.57, "mean it can bring your ideas to life more accurately and vividly than ever before."),
    (81.1, 84.57, "G P T six point three Astra is also a better collaborator."),
    (85.03, 86.37, "It communicates clearly,"),
    (86.88, 88.68, "uses your context effectively,"),
    (89.05, 90.35, "and gets what you need."),
    (93.05, 94.98, "It's also stronger at engineering."),
    (95.36, 99.84, "Turning ideas into detailed designs that you can continue to refine."),
    (105.29, 105.95, "You see,"),
    (106.1, 111.04, "G P T six point three Astra expands what people can accomplish with A I."),
    (117.03, 120.63, "It's for the things you know, the things you've always wanted to build."),
    (121.61, 123.13, "Just bring your ideas."),
]
model = Kokoro("cache/kokoro-v1.0.onnx", "cache/styles.bin")
voice = np.zeros(6212592, "f")
for start, end, text in cues:
    x, fs = model.create(text, voice="af_kore", speed=1.06, lang="en-us")
    nz = np.flatnonzero(abs(x) > 0.009)
    x = x[max(0, nz[0] - 850) : nz[-1] + 1400]
    rate = len(x) / fs / (end - start)
    print(start, rate, text, flush=True)
    y = np.frombuffer(
        subprocess.check_output(
            [
                "ffmpeg",
                "-loglevel",
                "error",
                "-f",
                "f32le",
                "-ar",
                str(fs),
                "-i",
                "-",
                "-af",
                f"asetrate=22200,aresample=48000,atempo={rate * 24000 / 22200}",
                "-f",
                "f32le",
                "-",
            ],
            input=x.astype("f").tobytes(),
        ),
        "f",
    )
    y = 0.52 * np.tanh(y * 0.225 / np.std(y))
    y[-1200:] *= np.linspace(1, 0, 1200)
    i = round(start * 48000)
    voice[i : i + len(y)] += y
np.save("cache/voice.npy", voice)
