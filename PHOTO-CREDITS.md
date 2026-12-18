# Photo credits

The photos in `public/photos/` are licence-free stock images from [Unsplash](https://unsplash.com), used under the
[Unsplash License](https://unsplash.com/license): free for commercial use, no permission or attribution required
(credit is appreciated). They may not be sold unaltered or used to build a competing photo service.

**They are illustrative only.** They are not photos of Zephyr Tai's stock, staff, workshop or premises, and the
motorcycles shown are not necessarily Spiro, Ampersand or any model sold by Zephyr Tai. Replace them with the
business's own photos when available: keep the same file names (`<name>-<width>.webp`), or edit `src/lib/photos.ts`.

Each file was resized and converted to WebP at two widths. Source images:

| File | Used on | Source |
|---|---|---|
| `hero-electric` | Homepage hero | https://images.unsplash.com/photo-1607091083645-31f4e28dc9af |
| `bike-electric` | Homepage "Electric" card | https://images.unsplash.com/photo-1788344974599-1e773b02d6dc |
| `bike-petrol` | Homepage "Petrol" card | https://images.unsplash.com/photo-1605302596154-63eabbae53b5 |
| `repair-ev-charging` | Repairs: EV battery & charging | https://images.unsplash.com/photo-1623079398118-11b5da627a00 |
| `repair-ev-motor` | Repairs: Motor & controller | https://images.unsplash.com/photo-1623079400394-f07956928c3f |
| `repair-servicing` | Repairs: General servicing | https://images.unsplash.com/photo-1674006597292-c598b811a8d7 |
| `repair-engine` | Repairs: Petrol engine repairs | https://images.unsplash.com/photo-1623220988124-bcd1bad9a408 |
| `repair-workshop` | Repairs page hero | https://images.unsplash.com/photo-1650569663338-f6921d483868 |
| `parts-brakes` | Homepage photo-help panel | https://images.unsplash.com/photo-1603137000613-6833a8002b69 |
| `about-riders` | About page hero | https://images.unsplash.com/photo-1667844141292-0754524d5897 |
| `about-rider` | About page "Help on WhatsApp" card | https://images.unsplash.com/photo-1551356522-050fbef473bf |

## Zephyr Tai's own photos

Taken at the Zephyr Tai shop and workshop (Rehema College House) and supplied by the business in December 2026.
Stills were taken from the shop's own videos where needed. Faces are kept out of frame, `shop-wheel` is cropped below the
number plate, and `shop-front` is cropped to Zephyr Tai's entrance only (the neighbouring shop's sign is
left out). The original files are kept outside git (`pictures-videos/` is in `.gitignore`).

| File | Used on |
|---|---|
| `shop-front` | Homepage "Visit Zephyr Tai", Contact "Find us" |
| `shop-technician` | Repairs card "Petrol engine repairs", homepage repairs slideshow, About page |
| `shop-brake` | Repairs card "General servicing", workshop gallery, About "Repairs & servicing" card |
| `shop-wheel` | Workshop gallery, homepage repairs slideshow |
| `shop-floor` | Workshop gallery, Fleet page, homepage repairs slideshow |
| `shop-wiring` | Repairs card "EV battery & charging" |
| `shop-throttle` | Repairs card "Motor & controller" |
| `public/video/shop-technician-540.mp4` (poster `shop-clip-540`) | Repairs page "Inside our workshop" (silent, plays only on screen) |

### Homepage video (top of the page)

`public/video/hero-ride-1600.mp4` (3.1 MB, desktop) and `hero-ride-620.mp4` (1.0 MB, phones, portrait cut), with
still posters `public/photos/hero-ride-<1600|620>.webp`. Free stock footage from Pexels: "A woman and a man riding
motorcycles", video 9607155, https://www.pexels.com/video/a-woman-and-a-man-riding-motorcycles-9607155/
(Pexels licence: free to use, no attribution required; credit is kept here anyway). Changes made: mirrored so the
riders sit on the right, trimmed to a 13 s loop whose end crossfades into its start, cropped for phones, recompressed.
It is generic footage, not Zephyr Tai's customers or bikes; swap in your own riding video when you have one.

`scripts/hero/bike-cutout.png` is the red Ampersand bike from the photo below with its background removed
(made by `scripts/hero/cutout.py`), kept for later use. It is not on the site.

### Homepage animated motorcycle

`public/photos/ampersand-bike-<760|380>.webp`: photo of a red Ampersand electric motorcycle, **supplied by Zephyr Tai**
(not a stock photo). It was cropped to the motorcycle, so the "Ampersand Hurlingham" station sign above it is cut out.
The Ampersand name on the tank is still visible. **Before launch, confirm you have permission to use this photo**:
it appears to come from Ampersand. If not, replace the file with your own photo of a motorcycle taken from the same
side and angle. The highlight outlines in `src/components/BikeExplorer.tsx` (the `PARTS` list) are drawn in this photo's
pixel coordinates (760 × 450), so a different photo needs those positions updated.

### Category banners

`public/photos/categories/<category-slug>-<960|480>.webp` (16:10, Categories page and category pages) are cropped from
these images. `steering-frame` reuses the `bike-electric` photo above.

| Name | Category banner(s) | Source |
|---|---|---|
| `brakes` | braking-systems | https://images.unsplash.com/photo-1770400770192-05b8b1cdb8fb |
| `chain-kit` | chains-sprockets | https://images.unsplash.com/photo-1769537754999-724044ec2e32 |
| `engine` | engine-parts | https://images.unsplash.com/photo-1629310601207-bb59daf1763b |
| `lighting` | lighting | https://images.unsplash.com/photo-1774133431278-32ee67540eed |
| `wheel` | wheels-tyres | https://images.unsplash.com/photo-1557738055-02846016179d |
| `suspension` | suspension | https://images.unsplash.com/photo-1654442773541-12a2ab1a6d05 |
| `battery` | batteries | https://images.unsplash.com/photo-1765211003026-f7666ea3a948 |
| `oil` | filters-lubricants | https://images.unsplash.com/photo-1762604462421-fff920b0c418 |
| `controls` | cables-controls | https://images.unsplash.com/photo-1762012507732-e96794a2b97b |
| `clutch` | clutch-components | https://images.unsplash.com/photo-1548430708-af0c91b3fb14 |
| `mirror` | bodywork-accessories | https://images.unsplash.com/photo-1777228432384-afcc121f1775 |
| `wiring` | electrical-components | https://images.unsplash.com/photo-1761507320645-b11a00bfcc34 |
| `ev-motor` | ev-motors-controllers | https://images.unsplash.com/photo-1692719094491-2746e82a8595 |
| `ev-charging` | ev-charging-wiring | https://images.unsplash.com/photo-1623079398118-11b5da627a00 |

For the category and part photos, images with prominent brand logos were avoided so nothing suggests a partnership
or stock Zephyr Tai doesn't have. One earlier photo does show a brand: `repair-workshop` (Repairs page hero) has a
Suzuki badge on the fuel tank. Replace it if that is a concern.

**Product photos** (`public/photos/products/`) are Zephyr Tai's own product images from Odoo, converted by
`scripts/import-odoo.py`. They are not stock photos. Products without an Odoo image show "Photo coming soon".
