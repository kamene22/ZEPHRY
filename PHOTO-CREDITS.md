# Photo credits

Most photos on the site are Zephyr Tai's own. The exceptions are two bike-type photos and one riding video in the homepage slideshow, and the
**category banners** (both listed below), which are licence-free stock images from [Unsplash](https://unsplash.com) used under
the [Unsplash License](https://unsplash.com/license) (free for commercial use, no attribution required). Those are illustrative
only: not Zephyr Tai's stock, staff or premises, and not necessarily the exact models listed beside them.

The stock photos that used to sit on the homepage, About, Motorcycles and Shop pages, and the Pexels riding video at the
top of the homepage, were removed in December 2026 and replaced with the shop's own photos.

## Zephyr Tai's own photos

Taken at the Zephyr Tai shop and workshop (Rehema College House) and supplied by the business in December 2026.
Stills were taken from the shop's own videos where needed. Faces are kept out of frame, `shop-wheel` is cropped below the
number plate, and `shop-front` is cropped to Zephyr Tai's entrance only (the neighbouring shop's sign is
left out). The original files are kept outside git (`pictures-videos/` is in `.gitignore`).

| File | Used on |
|---|---|
| `shop-banner-repairs`, `shop-banner-fleet`, `shop-banner-about` | Top banners of Repairs, Fleet and About (three workshop shots side by side) |
| `shop-front` | Homepage "Visit Zephyr Tai", Contact "Find us" |
| `shop-technician` | Repairs card "Petrol engine repairs", homepage repairs slideshow, About page |
| `shop-brake` | Repairs card "General servicing", workshop gallery, About "Repairs & servicing" card |
| `shop-wheel` | Workshop gallery, homepage repairs slideshow |
| `shop-floor` | Workshop gallery, Fleet page, homepage repairs slideshow |
| `shop-wiring` | Repairs card "EV battery & charging" |
| `shop-throttle` | Repairs card "Motor & controller", categories page banner |
| `public/video/shop-technician-540.mp4` (poster `shop-clip-540`) | Repairs page "Inside our workshop" (silent, plays only on screen) |

### Supplied 19 December 2026

Two photos and three short videos from the shop. Stills were taken from the videos. Faces and number plates are kept out
of frame (the crops start below riders' and technicians' faces; the plate beside the red bike is cropped off).

| File | From | Used on |
|---|---|---|
| `shop-ev-check` | photo: technician checking a red electric bike with its rider | Homepage slideshow ("Spiro"), homepage "Motor & controller" slideshow |
| `shop-ev-phone` | tighter crop of the same photo | About "Help on WhatsApp" card |
| `shop-ev-wiring` | still from a video of wiring work under a red Tankvolt's seat | Homepage "EV battery & charging" slideshow |
| `shop-entrance-bikes` | photo: electric bikes at the entrance in the evening | About "Spare parts" card, Motorcycles page banner, Shop page banner |

### Homepage slideshow (top of the page)

`src/components/HeroBikes.tsx`: a full-width slideshow, one make or type of bike per slide, Ampersand first, then Spiro,
then commuter, street and trail bikes. Clicking the bike opens its parts; the model chips open each model's parts page.

| Slide | Photo | Source |
|---|---|---|
| Ampersand | `bike-ampersand-cutout` | Zephyr Tai (see the Ampersand note below) |
| Spiro | `shop-ev-check` | Zephyr Tai (our workshop; replace with a photo of a Spiro when there is one) |
| Commuter bodas | `bike-commuter` | Unsplash, Marwan Ahmed: https://unsplash.com/photos/foHmI_Byb8w |
| Street bikes | video `public/video/hero-ride-<1600\|620>.mp4`, stills `public/photos/hero-ride-<1600\|620>.webp` | Pexels, "A woman and a man riding motorcycles" (video 9607155): https://www.pexels.com/video/a-woman-and-a-man-riding-motorcycles-9607155/ (Pexels licence: free to use, no attribution required). Mirrored, trimmed to a 13 s loop, a portrait cut for phones. Generic footage, not Zephyr Tai's customers or bikes. |
| Trail bikes | `bike-trail` | Unsplash, Nick Wood: https://unsplash.com/photos/Y0u3Pj5giyI |

The stock photos were cropped to 16:9 and saved as WebP at 1400 and 760 px. Swap in your own side-view photos when you
have them (same file names, or edit `src/lib/photos.ts`). To add a type, add its photo and a line to `SLIDES`.

`bike-ampersand-cutout-<701|380>.webp` is made from `scripts/hero/bike-cutout.png` below (same permission question as the
Ampersand photo).

`scripts/hero/bike-cutout.png` is the red Ampersand bike from the photo below with its background removed
(made by `scripts/hero/cutout.py`). Its web copy is the Ampersand slide in the homepage slideshow.

### Homepage animated motorcycle

`public/photos/ampersand-bike-<760|380>.webp`: photo of a red Ampersand electric motorcycle, **supplied by Zephyr Tai**
(not a stock photo). It was cropped to the motorcycle, so the "Ampersand Hurlingham" station sign above it is cut out.
The Ampersand name on the tank is still visible. **Before launch, confirm you have permission to use this photo**:
it appears to come from Ampersand. If not, replace the file with your own photo of a motorcycle taken from the same
side and angle. The highlight outlines in `src/components/BikeExplorer.tsx` (the `PARTS` list) are drawn in this photo's
pixel coordinates (760 × 450), so a different photo needs those positions updated.

### Category banners

`public/photos/categories/<category-slug>-<960|480>.webp` (16:10, Categories page and category pages) are cropped from
these images. `steering-frame` is a stock electric motorcycle side view (Unsplash photo-1788344974599-1e773b02d6dc).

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
or stock Zephyr Tai doesn't have.

**Product photos** (`public/photos/products/`) are Zephyr Tai's own product images from Odoo, converted by
`scripts/import-odoo.py`. They are not stock photos. Products without an Odoo image show "Photo coming soon".
