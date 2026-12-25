"""Drawing kit: palette, type, layout checks, captions and timing."""
import functools
import re

from PIL import Image, ImageDraw, ImageFont

W, H, FPS = 1280, 720, 30
LEFT, RIGHT, TOP, FLOOR = 64, 1216, 40, 608  # content must stay inside; captions live below FLOOR
PAPER, INK, MUTED, RULE = "#F7F5EF", "#1C2230", "#5B6373", "#D5D1C4"
CARD, TEAL, RUST, GOLD, TINT = "#FFFFFF", "#0B6E69", "#B8442A", "#8A6100", "#DDEEEB"
NIGHT, NIGHT_TEXT, NIGHT_DIM = "#182029", "#E9EDF0", "#93A0AC"
NIGHT_TEAL, NIGHT_RUST, NIGHT_GOLD = "#7FD6C9", "#F2A48F", "#EBCB7A"

INTER = "/usr/share/fonts/opentype/inter/Inter-%s.otf"
DEJAVU = "/usr/share/fonts/truetype/dejavu/%s.ttf"
FACES = {
    "text": INTER % "Regular", "medium": INTER % "Medium", "semi": INTER % "SemiBold", "bold": INTER % "Bold",
    "mono": DEJAVU % "DejaVuSansMono", "monobold": DEJAVU % "DejaVuSansMono-Bold", "symbol": DEJAVU % "DejaVuSans",
}
FALLBACK = {"\U0001f602", "\ufb33"}  # glyphs only DejaVu Sans carries


@functools.lru_cache(None)
def font(face, size):
    return ImageFont.truetype(FACES[face], size)


def pieces(text, face, size):
    for part in re.split("([" + "".join(FALLBACK) + "])", text):
        if part:
            yield part, font("symbol" if part in FALLBACK else face, size)


def width(text, face, size):
    return sum(f.getlength(part) for part, f in pieces(text, face, size))


def rgb(color):
    return tuple(int(color[i:i + 2], 16) for i in (1, 3, 5)) if isinstance(color, str) else color


def mix(color, ground, amount):
    a, b = rgb(color), rgb(ground)
    return tuple(round(b[i] + (a[i] - b[i]) * amount) for i in range(3))


def ease(value):
    value = min(1.0, max(0.0, value))
    return 1 - (1 - value) ** 3


class Frame:
    """One frame. `boxes` collects every text rectangle so check.py can test layout."""

    def __init__(self, t, cues):
        self.image = Image.new("RGB", (W, H), PAPER)
        self.draw = ImageDraw.Draw(self.image)
        self.t = t
        self.cues = cues
        self.boxes = []

    def on(self, cue, delay=0.0, over=0.45):
        """Reveal amount, 0 to 1, starting when caption number `cue` starts."""
        return ease((self.t - self.cues[cue] - delay) / over)

    def text(self, x, y, text, size=24, face="text", color=INK, ground=PAPER, a=1.0, align="left", limit=None):
        """Draw at a baseline. `limit` is the right-hand edge the text must not cross."""
        length = width(text, face, size)
        x -= {"left": 0, "center": length / 2, "right": length}[align]
        ascent, descent = round(size * 0.76), round(size * 0.22)
        if a > 0.02:
            self.boxes.append((x, y - ascent, x + length, y + descent, text, limit))
            pen = x
            for part, f in pieces(text, face, size):
                self.draw.text((pen, y), part, font=f, fill=mix(color, ground, a), anchor="ls")
                pen += f.getlength(part)
        return x + length

    def spans(self, x, y, parts, size, ground, a=1.0, limit=None):
        for text, color in parts:
            x = self.text(x, y, text, size, "mono", color, ground, a, limit=limit)

    def box(self, x0, y0, x1, y1, fill=CARD, outline=RULE, a=1.0, radius=10, line=2, ground=PAPER):
        if a > 0.02:
            edge = mix(outline, ground, a) if outline else None
            self.draw.rounded_rectangle((x0, y0, x1, y1), radius, mix(fill, ground, a), edge, line)

    def line(self, points, color=INK, a=1.0, thick=3, ground=PAPER):
        if a > 0.02:
            self.draw.line(points, mix(color, ground, a), thick, joint="curve")

    def arrow(self, x0, y0, x1, y1, color=INK, a=1.0, thick=3):
        """Axis-aligned arrow that grows from its tail."""
        if a <= 0.02:
            return
        x, y = x0 + (x1 - x0) * a, y0 + (y1 - y0) * a
        dx, dy = (x1 > x0) - (x1 < x0), (y1 > y0) - (y1 < y0)
        self.draw.line((x0, y0, x - dx * 8, y - dy * 8), color, thick)
        self.draw.polygon([(x, y), (x - dx * 12 - dy * 7, y - dy * 12 - dx * 7),
                           (x - dx * 12 + dy * 7, y - dy * 12 + dx * 7)], color)

    def title(self, text, a=1.0):
        self.text(LEFT, 92, text, 38, "bold", a=a, limit=RIGHT)

    def source(self, text, a=1.0):
        self.text(LEFT, 600, text, 17, color=MUTED, a=a, limit=RIGHT)


KEYWORDS = re.compile(r"(\"[^\"]*\"|`[^`]*`|//.*|\b(?:const|return|if|throw|new|try|finally|import|from|typeof|catch)\b)")


def code_parts(line):
    parts = []
    for piece in KEYWORDS.split(line):
        if piece:
            color = NIGHT_TEXT
            if piece.startswith("//"):
                color = NIGHT_DIM
            elif piece[0] in "\"`":
                color = NIGHT_GOLD
            elif KEYWORDS.fullmatch(piece):
                color = NIGHT_TEAL
            parts.append((piece, color))
    return parts


def code(frame, x, y, right, lines, size=20, a=1.0, step=None, label=None, lit=(), glow=0.0):
    """Dark code panel. `lit` rows get a highlight band of strength `glow`."""
    step = step or round(size * 1.6)
    top = y + (44 if label else 18)
    bottom = top + step * len(lines) + 12
    frame.box(x, y, right, bottom, NIGHT, None, a)
    if label:
        frame.text(x + 22, y + 30, label, 17, "medium", NIGHT_DIM, NIGHT, a, limit=right - 16)
    for row, line in enumerate(lines):
        base = top + step * row + round(step * 0.68)
        ground = NIGHT
        if row in lit and glow > 0.02:
            ground = mix("#2C4A4E", NIGHT, glow)
            frame.draw.rectangle((x + 10, top + step * row, right - 10, top + step * (row + 1) - 1), ground)
        frame.spans(x + 22, base, line if isinstance(line, list) else code_parts(line), size, ground, a, right - 16)
    return bottom


CAPTION_SIZE, CAPTION_WIDTH, READING = 27, 1080, 15.0


@functools.lru_cache(None)
def wrap(text):
    if width(text, "medium", CAPTION_SIZE) <= CAPTION_WIDTH:
        return (text,)
    words = text.split()
    halves = [(" ".join(words[:i]), " ".join(words[i:])) for i in range(1, len(words))]
    best = min(halves, key=lambda h: max(width(part, "medium", CAPTION_SIZE) for part in h))
    if max(width(part, "medium", CAPTION_SIZE) for part in best) > CAPTION_WIDTH:
        raise ValueError(f"caption needs three lines: {text}")
    return best


def caption(frame, text):
    frame.draw.rectangle((0, 624, W, H), NIGHT)
    lines = wrap(text)
    for row, line in enumerate(lines):
        base = 682 if len(lines) == 1 else 664 + 36 * row
        frame.draw.text((W / 2, base), line, font=font("medium", CAPTION_SIZE), fill=NIGHT_TEXT, anchor="ms")


class Film:
    """Scenes are (draw function, [caption, ...]). Timing follows caption length."""

    def __init__(self, name, scenes):
        self.name = name
        self.scenes = []
        self.cues = []
        clock = 0
        for draw, captions in scenes:
            start, cues = clock, []
            for text in captions:
                frames = round(max(2.8, len(text) / READING + 0.5) * FPS)
                cues.append((clock - start) / FPS)
                self.cues.append((clock / FPS, (clock + frames) / FPS, text))
                clock += frames
            self.scenes.append((start, clock, draw, cues))
        self.frames = clock

    @property
    def duration(self):
        return self.frames / FPS

    def frame(self, index):
        start, end, draw, cues = next(s for s in self.scenes if s[0] <= index < s[1])
        frame = Frame((index - start) / FPS, cues)
        draw(frame)
        # A short dip to paper separates scenes; the first and last frames stay whole.
        fade = min(1.0, (index - start + 1) / 8 if start else 1.0, (end - index) / 8 if end < self.frames else 1.0)
        if fade < 1:
            frame.image = Image.blend(Image.new("RGB", (W, H), PAPER), frame.image, fade)
            frame.draw = ImageDraw.Draw(frame.image)
        now = index / FPS
        caption(frame, next(text for a, b, text in self.cues if a <= now + 1e-6 < b))
        return frame

    def vtt(self):
        def stamp(seconds):
            ms = round(seconds * 1000)
            return f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02}.{ms % 1000:03}"

        blocks = [f"{i}\n{stamp(a)} --> {stamp(b)}\n" + "\n".join(wrap(text))
                  for i, (a, b, text) in enumerate(self.cues, 1)]
        return "WEBVTT\n\n" + "\n\n".join(blocks) + "\n"
