"""Import Zephyr Tai's Odoo product export into the website catalogue.

Usage (from the project folder):
    python -I scripts/import-odoo.py "C:/path/to/Product (product.template).csv"

Export from Odoo: Inventory -> Products -> select all -> Export, with the fields
id, is_favorite, name, default_code, list_price, standard_price, qty_available, image_1920.

Writes:
  src/data/catalog.ts            products shown on the site (cost prices are NOT included)
  public/photos/products/*.webp  product photos (deduplicated, max 800 px)
  CATALOGUE-REVIEW.csv           products held back or needing a check, for the team to fix in Odoo
Re-run after every new export. Then run: node scripts/generate-seed.mjs (Supabase seed) and npm run build.
"""
import base64, csv, hashlib, io, json, os, re, sys
from datetime import date
from PIL import Image

csv.field_size_limit(10**9)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PHOTO_DIR = os.path.join(ROOT, 'public', 'photos', 'products')
MAX_SIDE = 800

# ---------- names ----------
TYPOS = {
    r'\bcolunm\b': 'Column', r'\bassemply\b': 'Assembly', r'\bmirrow\b': 'Mirror', r'\blamb\b': 'Lamp',
    r'\bdrump\b': 'drum', r'\bswich\b': 'Switch', r'\brotem\b': 'Rotor', r'\btripple\b': 'Triple', r'\bnoozle\b': 'Nozzle',
    r'\btyre puncture\b': 'Tyre Puncture Repair',
}
KEEP_UPPER = {'MID', 'CBS', 'LED', 'USB', 'DC-DC', 'PP', 'HX', 'TVS', 'CBT125', 'HG', 'HDS', 'TMT', 'FS', 'RR.', 'FR.', 'L', 'R', 'AB', 'V2', 'M1V2', 'M2', 'P206', 'P267A', 'E46', 'E66'}
SPECIAL = {'TAILG': 'TailG', 'TAILG.': 'TailG', 'ALPHA': 'Alpha', 'MATRIX': 'Matrix', 'GEN': 'Gen'}


def clean_name(raw: str) -> str:
    s = raw
    s = re.sub(r'\(\s*kirinyaga[^)]*\)', '', s, flags=re.I)          # "(Kirinyaga)", "(kirinyaga rd)": supplier street, not a brand
    s = re.sub(r'\bkirinyagah?\b\s*-?', '', s, flags=re.I)
    s = re.sub(r'\(\s*\d{5}-[A-Z0-9-]+\s*\)', '', s)                    # part number repeated in the name
    s = re.sub(r'\bFR\.\s*', 'Front ', s); s = re.sub(r'\bRR\.\s*', 'Rear ', s)
    s = re.sub(r'\bR\.\s*(Front|Rear)', r'Right \1', s); s = re.sub(r'\bL\.\s*(Front|Rear)', r'Left \1', s)
    for pat, rep in TYPOS.items():
        s = re.sub(pat, rep, s, flags=re.I)
    s = re.sub(r'\s+', ' ', s).strip(' -.')

    def word(m):
        w = m.group(0); up = w.upper()
        if up in SPECIAL: return SPECIAL[up]
        if any(c.isdigit() for c in w): return up if re.fullmatch(r'[A-Za-z]+\d+[A-Za-z0-9]*', w) else w
        if up in KEEP_UPPER and w.isupper(): return up
        return w.capitalize() if w.isupper() and len(w) > 1 else w
    s = re.sub(r"[A-Za-z0-9.&/'-]+", word, s)
    return s[:1].upper() + s[1:]


# ---------- categories (first match wins; order matters) ----------
RULES = [
    ('cat-bike', r'flat fork|swing arm|triple clamp'),
    ('cat-suspension', r'fork assembly'),
    ('cat-light', r'light|\blamp\b|headlamp|bulb|indicator|turn signal|reflector|flasher'),
    ('cat-drop', r'\boil\b|grease|fluid|powerex'),
    ('cat-cable', r'brake cable|brake wire|\bcable\b'),
    ('cat-motor', r'motor|controller|throttle'),
    ('cat-plug', r'dc-dc|power loom|wire harness|power off switch|\bwire\b|charger'),
    ('cat-chain', r'chain|sprocket|pinion'),
    ('cat-brake', r'brake|caliper|rotor|\bdisc\b|\bcbs\b|master cylinder|cylinder switch|brake pad'),
    ('cat-suspension', r'shock|suspension|\bseal\b|dustproof|dust cap|damper'),
    ('cat-bike', r'steering|ball race|retainer|shaft ring|tapered bearing|direction column|handle ?bar|stand|kick|footrest|rear fork|subframe|rack|bumper|pressure block|connect bar|triangle plate|bracket spring|bolt nut|tank rank'),
    ('cat-wheel', r'tyre|tire|\btube\b|wheel|\brim\b|bearing 6\d{3}|valve|tubeless|puncture|axion|axle'),
    ('cat-bolt', r'switch|horn|ignition|lock|display|speaker'),
    ('cat-shield', r'.'),
]

MAKE_VARIANT = {'Spiro': 'vr-ekon450m1', 'Ampersand': 'vr-alpha'}


def make_of(odoo_id: str, name: str):
    n = name.lower()
    if 'ztv2_spiro' in odoo_id or 'spiro' in n: return 'Spiro'
    if 'ztv2_amp' in odoo_id or re.search(r'ampersand|tailg|alpha|\bmid\b|matrix|cbt125', n): return 'Ampersand'
    if re.search(r'\btvs\b', n): return 'TVS'
    return None


def slugify(s: str) -> str:
    return re.sub(r'-+', '-', re.sub(r'[^a-z0-9]+', '-', s.lower())).strip('-')


def num(v):
    try: return float(v or 0)
    except ValueError: return 0.0


def main(src):
    rows = list(csv.DictReader(open(src, encoding='utf-8', newline='')))
    os.makedirs(PHOTO_DIR, exist_ok=True)
    for f in os.listdir(PHOTO_DIR):
        if f.endswith('.webp'): os.remove(os.path.join(PHOTO_DIR, f))
    photo_cache, products, review, slugs = {}, [], [], set()
    today = date.today().isoformat()

    for r in rows:
        oid = r['id'].split('.', 1)[-1]
        raw_name = r['name'].strip()
        if re.search(r'job card|unspecified', raw_name, re.I):
            review.append([oid, r['default_code'], raw_name, '', 'Not imported', 'Service / job-card item, not a product']); continue
        name = clean_name(raw_name)
        price, cost, qty = num(r['list_price']), num(r['standard_price']), num(r['qty_available'])
        reasons = []
        if price <= 1: reasons.append('No selling price in Odoo')
        elif price == 1000 and cost == 0:   # shown on request of the business, but flagged for checking
            review.append([oid, r['default_code'], raw_name, f'{price:g}', 'Shown at KSh 1,000', 'Price may be a placeholder (KSh 1,000 with no cost in Odoo): confirm it'])
        if re.search(r'per spoon', raw_name, re.I): reasons.append('Workshop item sold by the spoon')
        if 1 < price < cost: review.append([oid, r['default_code'], raw_name, f'{price:g}', 'Shown', 'Selling price is lower than the cost price in Odoo: check for a typo'])
        if qty < 0: review.append([oid, r['default_code'], raw_name, f'{price:g}', 'Shown with stock 0', f'Odoo stock is negative ({qty:g}): count it'])

        m = re.match(r'product_template_(\d+)', oid)
        key = f'odoo-{m.group(1)}' if m else 'odoo-' + slugify(oid.replace('ztv2_', ''))
        sku = r['default_code'].strip() or (f'ZT-{m.group(1)}' if m else key.upper())
        make = make_of(oid, raw_name)
        cat = next(c for c, pat in RULES if re.search(pat, name, re.I))

        images = []
        if r['image_1920']:
            data = base64.b64decode(r['image_1920'])
            h = hashlib.sha1(data).hexdigest()[:12]
            if h not in photo_cache:
                im = Image.open(io.BytesIO(data))
                im = im.convert('RGBA')
                bg = Image.new('RGBA', im.size, (255, 255, 255, 255)); bg.alpha_composite(im)
                im = bg.convert('RGB'); im.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)
                im.save(os.path.join(PHOTO_DIR, f'{h}.webp'), 'WEBP', quality=80, method=6)
                photo_cache[h] = im.size
            images = [{'id': f'img-{key}', 'url': f'/photos/products/{h}.webp', 'alt': name, 'sort_order': 0}]

        slug = slugify(name)
        if slug in slugs: slug = slugify(f'{name}-{sku}')
        slugs.add(slug)

        specs = []
        if make: specs.append({'label': 'Make', 'value': make})
        # Odoo's internal reference is the maker's part number for Spiro/Ampersand parts. It is already the SKU,
        # so it's named in the description rather than repeated as a separate "Part no." line.
        pn = r['default_code'].strip() if make and r['default_code'].strip() else None
        fitments = []
        if make in MAKE_VARIANT:
            fitments = [{'variant_id': MAKE_VARIANT[make], 'status': 'unverified', 'notes': f'Listed as {"an" if make[0] in "AEIOU" else "a"} {make} part. Send us your model or a photo to confirm.'}]
        desc = (f'{make} motorcycle part' + (f', part number {pn}' if pn else '') + '. Not sure it fits your bike? Send us a photo of the part or your motorcycle on WhatsApp.') if make \
            else 'Not sure it fits your bike? Send us a photo of the part or your motorcycle on WhatsApp.'

        archived = bool(reasons)
        for why in reasons: review.append([oid, r['default_code'], raw_name, f'{price:g}', 'Hidden from the shop', why])
        if not images and not archived: review.append([oid, r['default_code'], raw_name, f'{price:g}', 'Shown without a photo', 'No image in Odoo'])
        products.append({
            'id': f'pr-{key}', 'slug': slug, 'sku': sku, 'name': name, 'brand_id': None, 'category_id': cat, 'subcategory_id': None,
            'classification': 'unspecified', 'oem_number': None, 'part_number': None, 'description': desc,
            'price': round(price) if not archived or price > 1 else 0, 'warranty': None,
            'featured': r['is_favorite'] == 'True' and not archived and bool(images) and qty > 0,
            'archived': archived, 'fitment_complete': False, 'is_demo': False, 'created_at': f'{today}T00:00:00.000Z',
            'images': images, 'specs': specs, 'fitments': fitments, 'relations': [],
            'stock': max(0, int(qty)), 'low_stock_threshold': 2,
        })

    # Same name twice in the shop is confusing: flag it.
    seen = {}
    for p in products:
        if p['archived']: continue
        seen.setdefault(p['name'].lower(), []).append(p['sku'])
    for n, skus in seen.items():
        if len(skus) > 1: review.append(['', ' / '.join(skus), n, '', 'Shown', f'{len(skus)} products with the same name: merge or rename in Odoo'])

    products.sort(key=lambda p: p['name'].lower())
    out = os.path.join(ROOT, 'src', 'data'); os.makedirs(out, exist_ok=True)
    body = ',\n'.join(json.dumps(p, ensure_ascii=False, separators=(',', ':')) for p in products)
    with open(os.path.join(out, 'catalog.ts'), 'w', encoding='utf-8') as f:
        f.write('// GENERATED by scripts/import-odoo.py from the Odoo product export. Do not edit by hand: change the product\n'
                '// in Odoo, export again and re-run the script. Cost prices are deliberately left out.\n'
                "import type { Product } from '../types';\n\n"
                f"export const CATALOG_IMPORTED = '{today}';\n\n"
                f'export const catalogProducts: Product[] = [\n{body},\n];\n')
    with open(os.path.join(ROOT, 'CATALOGUE-REVIEW.csv'), 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.writer(f); w.writerow(['odoo_id', 'sku', 'odoo_name', 'price', 'on_website', 'what_to_check']); w.writerows(review)

    live = [p for p in products if not p['archived']]
    by_cat = {}
    for p in live: by_cat[p['category_id']] = by_cat.get(p['category_id'], 0) + 1
    print(f'{len(products)} products imported: {len(live)} shown, {len(products) - len(live)} hidden; '
          f'{sum(p["stock"] > 0 for p in live)} in stock; {len(photo_cache)} photos; {len(review)} review rows')
    print('by category:', dict(sorted(by_cat.items(), key=lambda kv: -kv[1])))


if __name__ == '__main__':
    main(sys.argv[1])
