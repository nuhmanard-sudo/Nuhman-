"""Generate a short 5-second test video titled "Lemo Opuscar"."""
import subprocess, math
from PIL import Image, ImageDraw, ImageFont

W, H, FPS, SECS = 1280, 720, 30, 5
OUT = "video/lemo_opuscar.mp4"

def font(size):
    for p in ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
              "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"]:
        try: return ImageFont.truetype(p, size)
        except OSError: pass
    return ImageFont.load_default()

big, small = font(110), font(40)
ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo",
    "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", OUT],
    stdin=subprocess.PIPE)

for i in range(FPS * SECS):
    t = i / FPS
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    for y in range(H):  # animated gradient background
        k = y / H
        r = int(40 + 60 * math.sin(t + k * 3) ** 2)
        g = int(20 + 40 * k)
        b = int(90 + 120 * math.cos(t * 0.7 + k) ** 2)
        d.line([(0, y), (W, y)], fill=(r, g, b))
    # lemon-coloured bouncing circle
    cx = int(W / 2 + 420 * math.sin(t * 1.5)); cy = int(H * 0.78 + 30 * math.sin(t * 6))
    d.ellipse([cx - 40, cy - 40, cx + 40, cy + 40], fill=(255, 230, 60))
    # fade-in title
    a = min(1, t / 1.2)
    col = tuple(int(255 * a) for _ in range(3))
    txt = "Lemo Opuscar"
    w = d.textlength(txt, font=big)
    d.text(((W - w) / 2, H * 0.30), txt, font=big, fill=col)
    sub = "just testing"
    w2 = d.textlength(sub, font=small)
    d.text(((W - w2) / 2, H * 0.50), sub, font=small, fill=(255, 230, 60) if t > 1.5 else (0, 0, 0, 0))
    ff.stdin.write(img.tobytes())

ff.stdin.close(); ff.wait()
print("wrote", OUT)
