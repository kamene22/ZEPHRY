import { useEffect, useRef } from 'react';
import { photoProps, type PhotoName } from '../lib/photos';

/** A short silent clip that plays only while on screen, and never with reduced motion (the poster shows instead). */
function Clip({ src, poster, label }: { src: string; poster: string; label: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { if (!v.src) v.src = src; v.play().catch(() => {}); } else v.pause();
    }, { threshold: 0.4 });
    io.observe(v);
    return () => io.disconnect();
  }, [src]);
  return <video ref={ref} poster={poster} muted loop playsInline preload="none" disablePictureInPicture aria-label={label} />;
}

const TILES: PhotoName[] = ['shop-brake', 'shop-wheel', 'shop-floor'];

/** Real photos from the Zephyr Tai workshop: one clip plus three stills. */
export function WorkshopGallery() {
  return (
    <div className="shop-gallery">
      <figure className="shop-tile">
        <Clip src="/video/shop-technician-540.mp4" poster="/photos/shop-clip-540.webp" label="A Zephyr Tai technician at work in our workshop" />
      </figure>
      {TILES.map((t) => (
        <figure key={t} className="shop-tile"><img {...photoProps(t, '(max-width: 700px) 50vw, 25vw')} loading="lazy" decoding="async" /></figure>
      ))}
    </div>
  );
}
