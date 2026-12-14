const pagesToShow = (page, pages) => {
  const out = [], add = n => { if (n >= 1 && n <= pages && !out.includes(n)) out.push(n); };
  add(1);
  for (let n = page - 2; n <= page + 2; n++) add(n);
  add(pages);
  return out.sort((a, b) => a - b).flatMap((n, i, a) => (i && n - a[i - 1] > 1 ? ['…' + n, n] : [n]));
};

export default function Pager({ page, pages, onPage, total, size = 25 }) {
  const n = Number(total), from = (page - 1) * size + 1, to = Math.min(page * size, n);
  const count = Number.isFinite(n) && n > 0 && <p className="pager__count" role="status">{pages > 1 ? `Showing ${from.toLocaleString('en-IN')}–${to.toLocaleString('en-IN')} of ` : ''}<b>{n.toLocaleString('en-IN')}</b> {n === 1 ? 'record' : 'records'}</p>;
  if (!(pages > 1)) return count || null;
  return <>{count}<nav className="pager" aria-label="Pagination">
    {pagesToShow(page, pages).map(n => typeof n === 'string'
      ? <span key={n} className="pager__gap" aria-hidden="true">…</span>
      : <button key={n} type="button" className={`btn btn--sm pager__num${n === page ? ' is-current' : ''}`} aria-current={n === page ? 'page' : undefined}
          aria-label={`Page ${n}`} disabled={n === page} onClick={() => onPage(n)}>{n}</button>)}
  </nav></>;
}
