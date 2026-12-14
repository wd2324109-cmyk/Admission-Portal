import { Children, cloneElement, isValidElement, useLayoutEffect, useRef, useState } from 'react';

const list = c => Children.toArray(c);
const visibleText = n => typeof n === 'string' || typeof n === 'number' ? String(n)
  : isValidElement(n) ? (String(n.props.className || '').includes('sr-only') ? '' : list(n.props.children).map(visibleText).join('')) : '';
const num = v => { const t = v.replace(/[,\s]/g, ''); return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : NaN; };
const compare = (a, b) => {
  const x = a.trim(), y = b.trim();
  if (!x || x === '—' || !y || y === '—') return (!x || x === '—') - (!y || y === '—');
  const nx = num(x), ny = num(y);
  return !Number.isNaN(nx) && !Number.isNaN(ny) ? nx - ny : x.localeCompare(y, undefined, { numeric: true, sensitivity: 'base' });
};

export default function Table({ children, className = '', sort: serverSort, onSort }) {
  const server = typeof onSort === 'function';
  const [sort, setSort] = useState(null), [order, setOrder] = useState(null), bodyRef = useRef(null);
  const parts = list(children), head = parts.find(p => p.type === 'thead'), body = parts.find(p => p.type === 'tbody');
  const headRows = head ? list(head.props.children) : [], rows = body ? list(body.props.children).filter(isValidElement) : [];

  useLayoutEffect(() => {
    if (server || !sort || !bodyRef.current) { if (order) setOrder(null); return; }
    const shown = [...bodyRef.current.children].map(tr => [tr.dataset.k, tr.children[sort.col]?.textContent ?? '']);
    const next = shown.map((r, i) => [...r, i]).sort((a, b) => compare(a[1], b[1]) * sort.dir || a[2] - b[2]).map(r => r[0]);
    const now = shown.map(r => r[0]);
    if (next.some((k, i) => k !== now[i])) setOrder(next);
  });

  const click = col => setSort(s => (!s || s.col !== col ? { col, dir: 1 } : s.dir === 1 ? { col, dir: -1 } : null));
  const headOut = headRows.length === 1 ? cloneElement(head, {}, cloneElement(headRows[0], {}, list(headRows[0].props.children).map((th, col) => {
    if (!isValidElement(th) || !visibleText(th).trim() || (server && !th.props['data-sort'])) return th;
    const key = th.props['data-sort'], label = visibleText(th).trim();
    const on = server ? serverSort?.key === key : sort?.col === col, up = server ? serverSort?.dir === 'asc' : sort?.dir === 1;
    return cloneElement(th, { className: `${th.props.className || ''} sortable${on ? ' sorted' : ''}`.trim(), 'aria-sort': on ? (up ? 'ascending' : 'descending') : 'none' },
      <button type="button" className="sort-btn" onClick={() => (server ? onSort(key) : click(col))} title={`Sort by ${label}`}>
        {th.props.children}<span className="sort-mark" aria-hidden="true">{on ? (up ? '▲' : '▼') : '↕'}</span>
      </button>);
  }))) : head;

  const byKey = new Map(rows.map(r => [r.key, r]));
  const ordered = !server && sort && order ? [...order.map(k => byKey.get(k)).filter(Boolean), ...rows.filter(r => !order.includes(r.key))] : rows;
  const bodyOut = body ? cloneElement(body, { ref: bodyRef }, ordered.map(r => cloneElement(r, { 'data-k': r.key }))) : null;

  return <div className="table-wrap"><table className={`data ${className}`}>
    {parts.map(p => (p === head ? <Frag key="h">{headOut}</Frag> : p === body ? <Frag key="b">{bodyOut}</Frag> : p))}
  </table></div>;
}
const Frag = ({ children }) => children;
