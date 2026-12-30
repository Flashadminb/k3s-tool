"""Makes what a device says, English speech (the owner's choice, 2026-12-29) after a signal:
  src/voice.js     a low battery (src/battwarn.js), two bells first
  src/voicepwr.js  the power button held down (src/pwralarm.js), a siren first
Only needed to change the words or the voice; the result is kept in git. Free to use: Kokoro-82M (Apache-2.0), made on this computer, no service.
  pip install kokoro-onnx soundfile; needs ffmpeg, and kokoro-v1.0.int8.onnx + voices-v1.0.bin from the releases of thewh1teagle/kokoro-onnx
  python3 tools/say/voice.py /folder/with/both/files voice.js|voicepwr.js [voice]"""
import base64, os, subprocess, sys, tempfile
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro

R = 24000
TEXT = {"voice.js": {"WARN": "Battery low. Please charge this device.", "BLOCK": "Battery very low. The screen will turn off in one minute. Please charge now."},
        "voicepwr.js": {"POWER": "Warning! Do not turn off this device."}}
folder, name_js, voice = sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else "af_heart"

def tone(f, s, decay):
    t = np.arange(int(R * s)) / R
    v = np.sin(2 * np.pi * f * t) * np.exp(-decay * t)
    v[:200] *= np.linspace(0, 1, 200); v[-200:] *= np.linspace(1, 0, 200)
    return v
bell = lambda f, s: tone(f, s, 3.2) + .45 * tone(f * 2.01, s, 5) + .2 * tone(f * 3.02, s, 8)
def siren(s):
    """up and down three times, with overtones: small speakers are loudest around 1-3 kHz"""
    t = np.arange(int(R * s)) / R
    f = 1500 + 800 * np.sin(2 * np.pi * 3 / s * t - np.pi / 2)
    v = np.tanh(3 * np.sin(2 * np.pi * np.cumsum(f) / R))
    v[:100] *= np.linspace(0, 1, 100); v[-400:] *= np.linspace(1, 0, 400)
    return v
norm = lambda x, p: x / np.max(np.abs(x)) * p

k, out = Kokoro(folder + "/kokoro-v1.0.int8.onnx", folder + "/voices-v1.0.bin"), []
for name, text in TEXT[name_js].items():
    x, rate = k.create(text, voice=voice, speed=.95, lang="en-us")
    assert rate == R
    loud = np.where(np.abs(x) > .01 * np.max(np.abs(x)))[0]
    x = np.asarray(x, dtype=np.float64)[max(0, loud[0] - 1200):loud[-1] + 2400]
    x = np.tanh(x / np.sqrt(np.mean(x ** 2)) * .28)      # louder on a small speaker in a noisy hall
    signal = siren(1.5) if name == "POWER" else np.concatenate([bell(988, .5), bell(784, .95)])
    clip = np.concatenate([norm(signal, .93), np.zeros(R // 10 if name == "POWER" else 0), norm(x, .95), np.zeros(R // (5 if name == "POWER" else 2))])
    with tempfile.TemporaryDirectory() as t:
        sf.write(t + "/a.wav", clip, R)
        subprocess.run(["ffmpeg", "-v", "error", "-i", t + "/a.wav", "-ar", "22050", "-ac", "1", "-b:a", "40k", "-map_metadata", "-1", t + "/a.mp3"], check=True)
        out.append(f"/** {text} */\nexport const VOICE_{name} = \"{base64.b64encode(open(t + '/a.mp3', 'rb').read()).decode()}\";\n")
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../src", name_js)
open(dst, "w").write(f"// Made by tools/say/voice.py (voice: {voice}; Kokoro-82M, Apache-2.0): {"a siren" if name_js == "voicepwr.js" else "two bells"}, then speech, as MP3. Do not edit\n" + "".join(out))
print(name_js + ":", os.path.getsize(dst), "bytes")
