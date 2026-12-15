"""Cut the red Ampersand bike out of its background (no ML model: hand-traced outline + colour classification).

1. A traced outline of the bike (generous around the wheels): everything outside is background.
2. Shapes that are surely bike (body, battery box, tyres, discs, fork, headlight).
3. Inside the outline, pixels that look like the wall/pavement (Gaussian mixtures fitted on the
   background just outside the outline) are removed: the gaps between spokes, in the rack, under the seat.
Usage: python -I scripts/hero/cutout.py <photo> <out.png> [debug.png]
"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as ndi
from sklearn.mixture import GaussianMixture

src, out = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGB')
W, H = im.size
A = np.asarray(im).astype(np.float32) / 255

def poly_mask(pts):
    m = Image.new('L', (W, H), 0); ImageDraw.Draw(m).polygon(pts, fill=255); return np.asarray(m) > 0
def circle(cx, cy, r):
    yy, xx = np.mgrid[0:H, 0:W]; return (xx - cx) ** 2 + (yy - cy) ** 2 <= r * r
def ring(cx, cy, r0, r1):
    yy, xx = np.mgrid[0:H, 0:W]; d = (xx - cx) ** 2 + (yy - cy) ** 2; return (d <= r1 * r1) & (d >= r0 * r0)
def band(p, q, w):
    m = Image.new('L', (W, H), 0); ImageDraw.Draw(m).line([p, q], fill=255, width=w); return np.asarray(m) > 0

RW, FW = (372, 505, 106), (851, 491, 107)   # rear / front wheel: centre x, y, tyre radius

OUTLINE = [
    (252, 257), (270, 256), (300, 276), (340, 286), (385, 291), (440, 291), (480, 303), (520, 316), (552, 311),
    (582, 292), (606, 279), (640, 268), (690, 270), (702, 268), (684, 246), (678, 232), (690, 222), (676, 186),
    (656, 160), (653, 140), (666, 130), (690, 140), (702, 162), (708, 192), (716, 202), (738, 204), (748, 214),
    (744, 228), (768, 226), (790, 236), (806, 262), (820, 300), (822, 322), (806, 330), (782, 332), (786, 342),
    (805, 356), (840, 360), (872, 368), (896, 380), (888, 390), (930, 420), (962, 470), (962, 560),
    (742, 560), (735, 500), (744, 446), (735, 420), (712, 410), (700, 420), (698, 532), (650, 532), (600, 534),
    (566, 545), (570, 560), (548, 560), (530, 530), (478, 528), (476, 560),
    (265, 560), (262, 470), (250, 432), (246, 400), (250, 385), (262, 380), (252, 300), (246, 268),
]
inside = poly_mask(OUTLINE) | circle(*RW[:2], RW[2] + 2) | circle(*FW[:2], FW[2] + 2)
inside &= np.mgrid[0:H, 0:W][0] >= 120

SURE = (
    poly_mask([(320, 300), (420, 318), (520, 330), (600, 300), (690, 284), (735, 300), (730, 360), (700, 380),
               (640, 380), (580, 395), (520, 420), (440, 400), (360, 360), (318, 330)])
    | poly_mask([(608, 380), (688, 380), (688, 514), (585, 514), (592, 470)])                      # battery box
    | ring(*RW[:2], RW[2] - 20, RW[2] - 3) | ring(*FW[:2], FW[2] - 20, FW[2] - 3)       # tyres
    | circle(372, 505, 36) | circle(842, 497, 32)                                       # discs and hubs
    | band((762, 340), (852, 492), 20)                                                  # front fork
    | poly_mask([(748, 236), (790, 242), (816, 300), (812, 322), (770, 330), (742, 290)])  # headlight cowl
    | poly_mask([(772, 356), (890, 380), (870, 392), (760, 380)])                       # front mudguard
    | circle(673, 152, 16) | band((680, 175), (700, 260), 8)                            # mirror
    | circle(767, 332, 10) | circle(540, 437, 7)                                        # amber indicator, reflector
)
SURE &= inside

# background samples: a ring just outside the outline
dil = ndi.binary_dilation(inside, iterations=26)
bg_s = dil & ~ndi.binary_dilation(inside, iterations=3)
px = A.reshape(-1, 3)
def feats(p):
    r, g, b = p[:, 0], p[:, 1], p[:, 2]
    v = p.max(1); s = (v - p.min(1)) / (v + 1e-6)
    return np.stack([r, g, b, s, v], 1)
F = feats(px)
rng = np.random.default_rng(0)
bi = np.flatnonzero(bg_s.ravel()); fi = np.flatnonzero(SURE.ravel())
bi = rng.choice(bi, min(20000, len(bi)), replace=False); fi = rng.choice(fi, min(20000, len(fi)), replace=False)
gb = GaussianMixture(8, random_state=0).fit(F[bi])
gf = GaussianMixture(8, random_state=0).fit(F[fi])

unk = (inside & ~SURE).ravel()
lb = gb.score_samples(F[unk]); lf = gf.score_samples(F[unk])
v = F[unk, 4]
# explicit background colours: pavement / white walls (grey, bright) and the wooden wall (tan-orange)
pu = px[unk]; mx = pu.max(1); mn = pu.min(1); sat = (mx - mn) / (mx + 1e-6)
hue = np.zeros(len(pu))
d = (mx - mn) + 1e-6
r_, g_, b_ = pu[:, 0], pu[:, 1], pu[:, 2]
hue = np.where(mx == r_, ((g_ - b_) / d) % 6, np.where(mx == g_, (b_ - r_) / d + 2, (r_ - g_) / d + 4)) * 60
greyish = (sat < 0.2) & (mx > 0.42)
woody = (hue > 12) & (hue < 46) & (sat > 0.22) & (sat < 0.8) & (mx > 0.3)
is_fg = ((lf > lb + 1.5) | (v < 0.2)) & ~greyish & ~woody
mask = SURE.copy().ravel(); mask[np.flatnonzero(unk)[is_fg]] = True
mask = mask.reshape(H, W)
# wood colour is never bike: drop it everywhere (keeps the protected amber lights)
P = A; mxa = P.max(2); mna = P.min(2); sa = (mxa - mna) / (mxa + 1e-6); da = (mxa - mna) + 1e-6
ha = np.where(mxa == P[..., 0], ((P[..., 1] - P[..., 2]) / da) % 6, np.where(mxa == P[..., 1], (P[..., 2] - P[..., 0]) / da + 2, (P[..., 0] - P[..., 1]) / da + 4)) * 60
wood = (ha > 12) & (ha < 46) & (sa > 0.22) & (sa < 0.8) & (mxa > 0.3)
amber = circle(767, 332, 11) | circle(540, 437, 8) | poly_mask([(608, 380), (688, 380), (688, 514), (585, 514), (592, 470)])  # + battery box latch
mask &= ~(wood & ~amber)
# tidy: drop tiny islands and pinholes
mask = ndi.binary_opening(mask, iterations=1)
lab, n = ndi.label(mask); sizes = ndi.sum(mask, lab, range(1, n + 1))
mask = np.isin(lab, 1 + np.flatnonzero(sizes >= 400))
holes = ndi.binary_fill_holes(mask) & ~mask
hl, hn = ndi.label(holes); hs = ndi.sum(holes, hl, range(1, hn + 1))
mask |= np.isin(hl, 1 + np.flatnonzero(hs < 40))

alpha = Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))
rgba = im.copy(); rgba.putalpha(alpha)
bbox = alpha.point(lambda a: 255 if a > 8 else 0).getbbox()
rgba.crop(bbox).save(out)
print('saved', out, 'bbox', bbox)
if len(sys.argv) > 3:
    bg = Image.new('RGB', (W, H), (8, 20, 42)); bg.paste(im, mask=alpha); bg.save(sys.argv[3])
