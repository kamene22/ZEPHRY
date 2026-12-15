import { Link } from 'react-router-dom';
import type { Product } from '../types';
import { useCart, useGarage, useStore } from '../state/store';
import { compatibilityFor, variantInfo } from '../lib/fitment';
import { formatKsh } from '../lib/format';
import { FitTag, ProductImage, StockLine } from './ui';
import { Icon } from './Icon';

/** Short fitment summary when no motorcycle is selected, e.g. "Fits Boxer BM150 +1". Only confirmed records are counted. */
function fitSummary(p: Product, c: ReturnType<typeof useStore>['catalog']) {
  const confirmed = p.fitments.filter((f) => f.status === 'confirmed').map((f) => variantInfo(f.variant_id, c)).filter(Boolean);
  if (!confirmed.length) return null;
  const first = confirmed[0]!;
  return `Fits ${first.manufacturer.name} ${first.model.name}${confirmed.length > 1 ? ` +${confirmed.length - 1} more` : ''}`;
}

export function ProductCard({ product }: { product: Product }) {
  const { catalog } = useStore();
  const { activeBike } = useGarage();
  const cart = useCart();
  const brand = catalog.brands.find((b) => b.id === product.brand_id);
  const compat = compatibilityFor(product, activeBike, catalog.variants);
  const summary = !compat ? fitSummary(product, catalog) : null;
  const mine = activeBike ? variantInfo(activeBike.variant_id, catalog) : null;
  const url = `/parts/${product.slug}`;
  const inCart = cart.lines.find((l) => l.product_id === product.id)?.quantity ?? 0;
  const canAdd = product.stock > inCart;

  return (
    <article className="pcard">
      <Link to={url} className="pcard-img" tabIndex={-1} aria-hidden="true">
        <ProductImage product={product} />
        {product.is_demo && <span className="demo-flag">Demo</span>}
      </Link>
      <div className="pcard-body">
        <div className="spread">
          <span className="pcard-brand">{brand?.name ?? product.specs.find((x) => x.label === 'Make')?.value ?? '\u00a0'}</span>
          {product.classification !== 'unspecified' && <span className="tag tag-gold" style={{ fontSize: '0.66rem', padding: '1px 6px' }}>{product.classification === 'oem' ? 'OEM' : 'Aftermarket'}</span>}
        </div>
        <Link to={url} className="pcard-name">{product.name}</Link>
        <span className="pcard-sku">SKU {product.sku}</span>
        <div className="row" style={{ gap: 8 }}>
          <StockLine product={product} />
        </div>
        {compat === 'confirmed' && mine ? <span className="pcard-fit"><Icon name="check" size={15} strokeWidth={2.4} /> Fits your {mine.model.name}</span>
          : compat ? <div><FitTag status={compat} /></div> : summary ? <span className="xsmall muted">{summary}</span> : <span className="xsmall muted">Check fitment details</span>}
        <div className="pcard-price">{formatKsh(product.price)}</div>
        <div className="pcard-actions">
          <Link to={url} className="btn btn-outline">View details</Link>
          <button className="btn btn-navy" disabled={!canAdd} onClick={() => cart.add(product.id)}
            aria-label={`Add ${product.name} to cart`}>
            {product.stock <= 0 ? 'Sold out' : canAdd ? 'Add to cart' : 'Max in cart'}
          </button>
        </div>
      </div>
    </article>
  );
}
