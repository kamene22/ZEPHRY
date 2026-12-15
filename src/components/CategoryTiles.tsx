import { Link } from 'react-router-dom';
import type { Category } from '../types';
import { categoryPhotoProps } from '../lib/photos';
import { Icon } from './Icon';

/** A photo tile with the category name over it. Without a photo, the category icon on navy. */
export function CategoryTile({ category, count, to, sizes = '(max-width: 640px) 50vw, 25vw' }: { category: Category; count?: number; to?: string; sizes?: string }) {
  const photo = categoryPhotoProps(category.slug, category.name, sizes);
  return (
    <Link to={to ?? `/category/${category.slug}`} className="ctile">
      {photo ? <img {...photo} alt="" loading="lazy" /> : <span className="ctile-icon"><Icon name={category.icon} size={44} strokeWidth={1.2} /></span>}
      <span className="ctile-text">
        <b>{category.name}</b>
        {count !== undefined && <span>{count ? `${count} part${count === 1 ? '' : 's'}` : 'Coming soon'}</span>}
      </span>
    </Link>
  );
}

/** A row of category tiles that scrolls sideways. */
export function CategoryStrip({ items, label }: { items: { category: Category; count: number; to?: string }[]; label: string }) {
  return (
    <nav className="cstrip" aria-label={label}>
      {items.map(({ category, count, to }) => <CategoryTile key={category.id} category={category} count={count} to={to} sizes="260px" />)}
    </nav>
  );
}
