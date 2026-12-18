import { useState } from 'react';
import { api } from '../../lib/api';
import { useAdmin } from './Admin';
import { Spinner } from '../../components/ui';
import { CSV_TEMPLATE, CSV_TEMPLATE_COLUMNS, parseCsv } from '../../lib/csv';
import type { ImportReport, ImportRow } from '../../types';

export default function AdminImport() {
  const { refresh } = useAdmin();
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = async (f: File | undefined) => {
    if (!f) return;
    setErr(null); setReport(null);
    const parsed = parseCsv(await f.text());
    if (!parsed.length) return setErr('No rows found. Check the file has a header row.');
    if (!('sku' in parsed[0]) || !('name' in parsed[0])) return setErr('The file needs at least “sku” and “name” columns. Download the template below.');
    setRows(parsed); setFileName(f.name);
  };

  const cols = rows ? Object.keys(rows[0]) : [];
  const unknown = cols.filter((c) => !CSV_TEMPLATE_COLUMNS.includes(c));
  const issues = rows ? {
    noSku: rows.filter((r) => !r.sku).length,
    noPrice: rows.filter((r) => !r.price || !(Number(String(r.price).replace(/[^\d.]/g, '')) > 0)).length,
    noFits: rows.filter((r) => !r.fits).length,
    dupes: rows.length - new Set(rows.map((r) => r.sku?.toLowerCase())).size,
  } : null;

  const run = async () => {
    if (!rows) return;
    setBusy(true); setErr(null);
    try { const r = await api.admin.importProducts(rows); setReport(r); setRows(null); await refresh(); }
    catch (e) { setErr(e instanceof Error ? e.message : 'Import failed'); } finally { setBusy(false); }
  };

  return (
    <>
      <h1>Bulk CSV import</h1>
      <p className="muted small" style={{ maxWidth: '70ch' }}>Import or update products from a spreadsheet or POS export saved as CSV. Rows are matched by <b>SKU</b>: existing SKUs are updated (references are kept), new SKUs are created. Imported fitments are marked <i>unverified</i> until you confirm them. Images are added afterwards in the product editor.</p>
      <div className="panel stack">
        <div className="row">
          <label className="btn btn-navy">Choose CSV file<input type="file" accept=".csv,text/csv" hidden onChange={(e) => load(e.target.files?.[0])} /></label>
          <a className="btn btn-outline" download="zephyr-tai-products-template.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent(CSV_TEMPLATE)}`}>Download template</a>
        </div>
        <details className="small">
          <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Column guide</summary>
          <ul>
            <li><b>sku, name, category, price</b>: required. Price in KSh.</li>
            <li><b>subcategory, brand</b>: created automatically if new.</li>
            <li><b>classification</b>: “oem” or “aftermarket”.</li>
            <li><b>stock, low_stock_threshold</b>: whole numbers. Stock changes are logged as “import”.</li>
            <li><b>fits</b>: <code>Make|Model|cc|year</code> (for electric bikes write <code>ev</code> instead of cc, e.g. <code>Spiro|Ekon 450M1|ev|</code>), separate several with <code>;</code>. Motorcycles must exist in the catalogue first.</li>
            <li><b>specs</b>: <code>Label=Value;Label=Value</code>.</li>
            <li><b>featured</b>: yes/no. Yes shows the part on the homepage under "Picked by our team".</li>
            <li><b>fitting_price</b>: labour to fit one at our workshop, in KSh. Leave blank to keep the current price; "none" removes it.</li>
          </ul>
        </details>
        {err && <div className="form-error">{err}</div>}
      </div>

      {rows && issues && (
        <section className="panel" style={{ marginTop: 20 }}>
          <h2>Preview: {fileName}</h2>
          <div className="row small" style={{ marginBottom: 12 }}>
            <span className="tag tag-info">{rows.length} rows</span>
            {issues.noSku > 0 && <span className="tag tag-bad">{issues.noSku} missing SKU (skipped)</span>}
            {issues.noPrice > 0 && <span className="tag tag-bad">{issues.noPrice} missing price (skipped)</span>}
            {issues.dupes > 0 && <span className="tag tag-warn">{issues.dupes} duplicate SKUs (last row wins)</span>}
            {issues.noFits > 0 && <span className="tag tag-warn">{issues.noFits} without compatibility</span>}
            {unknown.length > 0 && <span className="tag tag-warn">Ignored columns: {unknown.join(', ')}</span>}
          </div>
          <div className="table-wrap"><table className="table">
            <thead><tr>{cols.filter((c) => CSV_TEMPLATE_COLUMNS.includes(c)).slice(0, 8).map((c) => <th key={c}>{c}</th>)}</tr></thead>
            <tbody>{rows.slice(0, 10).map((r, i) => <tr key={i}>{cols.filter((c) => CSV_TEMPLATE_COLUMNS.includes(c)).slice(0, 8).map((c) => <td key={c} className="small">{r[c]}</td>)}</tr>)}</tbody>
          </table></div>
          {rows.length > 10 && <p className="xsmall muted">Showing first 10 of {rows.length} rows.</p>}
          <div className="row" style={{ marginTop: 14 }}>
            <button className="btn btn-gold" onClick={run} disabled={busy}>{busy ? <Spinner small /> : `Import ${rows.length} rows`}</button>
            <button className="btn-text" onClick={() => setRows(null)}>Cancel</button>
          </div>
        </section>
      )}

      {report && (
        <section className="panel" style={{ marginTop: 20 }}>
          <h2>Import complete</h2>
          <div className="row" style={{ marginBottom: 12 }}>
            <span className="tag tag-ok">{report.created} created</span><span className="tag tag-info">{report.updated} updated</span><span className="tag tag-bad">{report.skipped.length} skipped</span>
          </div>
          {report.skipped.length > 0 && <><h3>Skipped rows</h3><ul className="small">{report.skipped.map((s, i) => <li key={i}>Row {s.row}: {s.reason}</li>)}</ul></>}
          {report.warnings.length > 0 && <details><summary className="small" style={{ cursor: 'pointer' }}>{report.warnings.length} data-quality warnings (missing images, compatibility…)</summary><ul className="small">{report.warnings.map((w, i) => <li key={i}>Row {w.row}: {w.message}</li>)}</ul></details>}
        </section>
      )}
    </>
  );
}
