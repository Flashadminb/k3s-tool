"""Makes src/voice.js: what a device with a low battery says (src/battwarn.js). Two bells, then English speech (the owner's choice, 2026-12-29).
Only needed to change the words or the voice; the result is kept in git. Free to use: Kokoro-82M (Apache-2.0), made on this computer, no service.
  pip install kokoro-onnx soundfile; needs ffmpeg, and kokoro-v1.0.int8.onnx + voices-v1.0.bin from the releases of thewh1teagle/kokoro-onnx
  python3 tools/say/voice.py /folder/with/both/files [voice]"""
import base64, os, subprocess, sys, tempfile
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro

R = 24000
TEXT = {"WARN": "Battery low. Please charge this device.", "BLOCK": "Battery very low. The screen will turn off in one minute. Please charge now."}
folder, voice = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else "af_heart"

def tone(f, s, decay):
    t = np.arange(int(R * s)) / R
    v = np.sin(2 * np.pi * f * t) * np.exp(-decay * t)
    v[:200] *= np.linspace(0, 1, 200); v[-200:] *= np.linspace(1, 0, 200)
    return v
bell = lambda f, s: tone(f, s, 3.2) + .45 * tone(f * 2.01, s, 5) + .2 * tone(f * 3.02, s, 8)
norm = lambda x, p: x / np.max(np.abs(x)) * p

k, out = Kokoro(folder + "/kokoro-v1.0.int8.onnx", folder + "/voices-v1.0.bin"), []
for name, text in TEXT.items():
    x, rate = k.create(text, voice=voice, speed=.95, lang="en-us")
    assert rate == R
    loud = np.where(np.abs(x) > .01 * np.max(np.abs(x)))[0]
    x = np.asarray(x, dtype=np.float64)[max(0, loud[0] - 1200):loud[-1] + 2400]
    x = np.tanh(x / np.sqrt(np.mean(x ** 2)) * .28)      # louder on a small speaker in a noisy hall
    clip = np.concatenate([norm(np.concatenate([bell(988, .5), bell(784, .95)]), .93), norm(x, .95), np.zeros(R // 2)])
    with tempfile.TemporaryDirectory() as t:
        sf.write(t + "/a.wav", clip, R)
        subprocess.run(["ffmpeg", "-v", "error", "-i", t + "/a.wav", "-ar", "22050", "-ac", "1", "-b:a", "40k", "-map_metadata", "-1", t + "/a.mp3"], check=True)
        out.append(f"/** {text} */\nexport const VOICE_{name} = \"{base64.b64encode(open(t + '/a.mp3', 'rb').read()).decode()}\";\n")
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../src/voice.js")
open(dst, "w").write(f"// Made by tools/say/voice.py (voice: {voice}; Kokoro-82M, Apache-2.0): two bells, then speech, as MP3. Do not edit\n" + "".join(out))
print("src/voice.js:", os.path.getsize(dst), "bytes")
