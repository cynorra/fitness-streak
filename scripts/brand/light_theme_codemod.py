"""One-off codemod: dark theme -> warm light theme. Context-aware for white text.
Usage: python scripts/brand/light_theme_codemod.py [--apply]"""
import re, sys, glob, io, os, collections

APPLY = '--apply' in sys.argv
SKIP = {'ShareCard.tsx', 'share-card.tsx', 'MapTracker.tsx', 'AnimatedSplashScreen.tsx', 'StreakFitLogo.tsx'}
BG, CARD, ALT, BORDER = '#FAF7F2', '#FFFFFF', '#F1ECE3', '#E6E0D6'
TEXT, MUTED, FAINT, GREEN = '#1F2A24', '#6B7468', '#9AA195', '#2E7D5B'

HEX = r"#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b"
stats = collections.Counter()


def hex_rgb(h):
    h = h.lstrip('#')
    if len(h) == 3:
        h = ''.join(c * 2 for c in h)
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def lum(h):
    r, g, b = hex_rgb(h)
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255


def is_dark(h):
    return lum(h) < 0.22


def is_white(h):
    return h.lower() in ('#fff', '#ffffff')


OPEN_RE = re.compile(r"^\s*[\w\[\]'\".]+:\s*\{\s*$")
CLOSE_RE = re.compile(r"^\s*\},?\s*$")


def block_bounds(lines, i):
    """Return (start, end) line range of the style object that contains line i."""
    l = lines[i]
    if re.search(r"\{[^{}]*\}", l) and not OPEN_RE.match(l):
        return i, i  # single-line object / inline style
    s = i
    while s > 0 and not OPEN_RE.match(lines[s]):
        s -= 1
    e = i
    while e < len(lines) - 1 and not CLOSE_RE.match(lines[e]):
        e += 1
    return s, e


def colored_bg(block):
    for m in re.finditer(r"backgroundColor:\s*([^,\n}]+)", block):
        v = m.group(1).strip()
        mh = re.match(r"['\"](" + HEX + r")['\"]", v)
        if mh:
            h = mh.group(1)
            if is_white(h) or is_dark(h):
                continue
            return True
        elif v.startswith(("'rgba(0", '"rgba(0')):
            return True  # dark translucent overlay (e.g. pill on a thumbnail) -> keep white text
        elif v.startswith(("'rgba", "'transparent", '"rgba', '"transparent')):
            continue
        else:
            return True  # dynamic colour / variable background -> assume coloured
    return False


KEY_RE = re.compile(r"^\s*(\w+):\s*\{")


def style_dict(lines):
    d = {}
    for i, l in enumerate(lines):
        m = KEY_RE.match(l)
        if not m:
            continue
        if re.search(r"\}\s*,?\s*$", l) and l.count('{') == l.count('}'):
            d[m.group(1)] = l
        else:
            e = i
            while e < len(lines) - 1 and not (CLOSE_RE.match(lines[e]) and len(lines[e]) - len(lines[e].lstrip()) == len(l) - len(l.lstrip())):
                e += 1
            d[m.group(1)] = '\n'.join(lines[i:e + 1])
    return d


NAMES_KEEP_WHITE = re.compile(r"btn|button|cta|fab|primary|save|submit|send|badge|active|selected|hero|cover|avatar|quickadd|signout|kind", re.I)


def keep_white(lines, i, sd):
    """Decide whether white text at line i sits on a coloured surface."""
    s, e = block_bounds(lines, i)
    blk = '\n'.join(lines[s:e + 1])
    km = KEY_RE.match(lines[s])
    name = km.group(1) if km else ''
    if colored_bg(blk) or (name and NAMES_KEEP_WHITE.search(name)):
        return True
    if name:
        base = re.sub(r"(Text|Label|Txt|Title|Caption|Value|Icon)$", "", name)
        if base != name:
            for cand in (base, base + 'Btn', base + 'Button', base + 'Wrap', base + 'Box', base + 'Fill'):
                if cand in sd and colored_bg(sd[cand]):
                    return True
    ctx = '\n'.join(lines[max(0, i - 4):i + 1])
    if colored_bg(ctx):
        return True
    for ref in re.findall(r"styles\.(\w+)", ctx):
        if ref in sd and (colored_bg(sd[ref]) or NAMES_KEEP_WHITE.search(ref)):
            return True
    return False


def process(path):
    src = io.open(path, encoding='utf-8', newline='').read()
    crlf = '\r\n' in src
    lines = src.replace('\r\n', '\n').split('\n')
    sd = style_dict(lines)
    out = list(lines)
    for i, l in enumerate(lines):
        n = l
        n = re.sub(r"#10b981\b", GREEN, n, flags=re.I)
        n = n.replace('rgba(16,185,129', 'rgba(46,125,91').replace('rgba(16, 185, 129', 'rgba(46, 125, 91')
        n = re.sub(r"#ff7a00\b", '#C96A12', n, flags=re.I)

        def key_sub(m):
            key, q, val = m.group(1), m.group(2), m.group(3)
            low = key.lower()
            hexm = re.fullmatch(HEX, val)
            rg = re.fullmatch(r"rgba\(\s*255\s*,\s*255\s*,\s*255\s*,\s*([\d.]+)\)", val)
            if low.startswith('background'):
                if hexm and is_dark(val):
                    L = lum(val)
                    stats['bg-dark'] += 1
                    return "%s: %s%s%s" % (key, q, BG if L < 0.045 else (CARD if L < 0.1 else ALT), q)
                if rg:
                    stats['bg-rgba'] += 1
                    a = float(rg.group(1))
                    return "%s: %s%s%s" % (key, q, CARD if a <= 0.07 else ALT, q)
            elif 'border' in low:
                if (hexm and is_dark(val)) or rg:
                    stats['border'] += 1
                    return "%s: %s%s%s" % (key, q, BORDER, q)
            elif low == 'color':
                if rg:
                    stats['text-rgba'] += 1
                    return "%s: %srgba(31,42,36,%s)%s" % (key, q, rg.group(1), q)
                if hexm:
                    h = val.lower()
                    if is_white(h):
                        if keep_white(lines, i, sd):
                            stats['white-kept'] += 1
                            return m.group(0)
                        stats['white->text'] += 1
                        return "%s: %s%s%s" % (key, q, TEXT, q)
                    if h in ('#444', '#555', '#333', '#222', '#3f3f46'):
                        stats['faint'] += 1
                        return "%s: %s%s%s" % (key, q, FAINT, q)
                    if h in ('#666', '#71717a', '#64748b', '#888', '#8b93a1', '#6b7280', '#94a3b8',
                             '#a1a1aa', '#aaa', '#d4d4d8', '#999', '#9ca3af', '#a3a3a3'):
                        stats['muted'] += 1
                        return "%s: %s%s%s" % (key, q, MUTED, q)
            elif low == 'placeholdertextcolor':
                stats['placeholder'] += 1
                return "%s: %s%s%s" % (key, q, FAINT, q)
            return m.group(0)

        n = re.sub(r"\b(\w*[cC]olor):\s*(['\"])(" + HEX + r"|rgba\([^)]*\))\2", key_sub, n)

        def prop_sub(m):
            name, q, val = m.group(1), m.group(2), m.group(3)
            h = val.lower()
            if name == 'placeholderTextColor':
                stats['placeholder'] += 1
                return "%s=%s%s%s" % (name, q, FAINT, q)
            if name in ('color', 'tintColor') and is_white(h):
                ctx = '\n'.join(lines[max(0, i - 6):i + 1])
                refs = re.findall(r"styles\.(\w+)", ctx)
                if NAMES_KEEP_WHITE.search(ctx) or colored_bg(ctx) or any(r in sd and colored_bg(sd[r]) for r in refs):
                    stats['icon-white-kept'] += 1
                    return m.group(0)
                stats['icon-white->text'] += 1
                return "%s=%s%s%s" % (name, q, TEXT, q)
            if name == 'color' and h in ('#666', '#888', '#94a3b8', '#64748b', '#71717a', '#aaa', '#a1a1aa'):
                stats['icon-muted'] += 1
                return "%s=%s%s%s" % (name, q, MUTED, q)
            if name == 'color' and h in ('#444', '#555', '#333'):
                stats['icon-faint'] += 1
                return "%s=%s%s%s" % (name, q, FAINT, q)
            return m.group(0)

        n = re.sub(r"\b(placeholderTextColor|color|tintColor)=(['\"])(" + HEX + r")\2", prop_sub, n)
        if 'colors=' in n or re.match(r"^\s*\[?\s*['\"]#", n):
            n = re.sub(r"'(" + HEX + r")'",
                       lambda m: "'%s'" % BG if is_dark(m.group(1)) and lum(m.group(1)) < 0.1 else m.group(0), n)
        out[i] = n
    text = '\n'.join(out).replace('<StatusBar style="light"', '<StatusBar style="dark"')
    return src, (text.replace('\n', '\r\n') if crlf else text)


files = [f for f in glob.glob('app/**/*.tsx', recursive=True) + glob.glob('components/*.tsx')
         if os.path.basename(f) not in SKIP]
changed = 0
for f in sorted(files):
    a, b = process(f)
    if a != b:
        changed += 1
        if APPLY:
            io.open(f, 'w', encoding='utf-8', newline='').write(b)
print('files changed:', changed, '/', len(files))
print(dict(stats))
