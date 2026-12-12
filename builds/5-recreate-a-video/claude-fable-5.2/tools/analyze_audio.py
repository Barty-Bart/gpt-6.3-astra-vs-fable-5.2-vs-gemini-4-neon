# Analysis-only: measures tempo / key / loudness envelope of the reference audio.
import sys, numpy as np, librosa
y, sr = librosa.load(sys.argv[1], sr=22050, mono=True)
print("dur", len(y)/sr)
oenv = librosa.onset.onset_strength(y=y, sr=sr)
tempo, beats = librosa.beat.beat_track(onset_envelope=oenv, sr=sr)
bt = librosa.frames_to_time(beats, sr=sr)
print("tempo", tempo, "nbeats", len(bt))
print("first beats", np.round(bt[:24],3))
print("ibi median", np.median(np.diff(bt)))
# tempogram global
tg = librosa.feature.tempo(onset_envelope=oenv, sr=sr, aggregate=None)
print("tempo over time (every ~5s):", np.round(tg[::int(5*sr/512)],1))
# chroma / key
ch = librosa.feature.chroma_cqt(y=y, sr=sr)
names = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B']
tot = ch.mean(axis=1)
print("chroma overall:", {n: round(float(v),2) for n,v in zip(names, tot)})
hop = 512
for t0 in range(0, 130, 5):
    a = int(t0*sr/hop); b = int((t0+5)*sr/hop)
    c = ch[:, a:b].mean(axis=1)
    top = np.argsort(c)[::-1][:4]
    rms = np.sqrt(np.mean(y[t0*sr:(t0+5)*sr]**2))
    print(f"{t0:3d}-{t0+5:3d}s rms={20*np.log10(rms+1e-9):6.1f}dB top chroma:", [names[i] for i in top])
# RMS per second
rms = [20*np.log10(np.sqrt(np.mean(y[i*sr:(i+1)*sr]**2))+1e-9) for i in range(int(len(y)/sr))]
print("rms/sec:", np.round(rms,1).tolist())
# strong onsets
on = librosa.onset.onset_detect(onset_envelope=oenv, sr=sr, units='time', delta=0.25)
print("n onsets", len(on))
print("onsets:", np.round(on,2).tolist())
