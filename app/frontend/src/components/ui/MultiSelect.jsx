import { useEffect, useId, useRef, useState } from 'react';

export default function MultiSelect({ label, allLabel, options, value, onChange }) {
  const [open, setOpen] = useState(false), box = useRef(null), id = useId();
  const items = (options || []).map(o => (Array.isArray(o) ? o : [o, o]));
  const labelOf = v => items.find(([k]) => k === v)?.[1] ?? v;
  const picked = value.filter(v => items.some(([k]) => k === v));

  useEffect(() => {
    if (!open) return;
    const away = e => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const esc = e => { if (e.key === 'Escape') { setOpen(false); box.current?.querySelector('button')?.focus(); } };
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  const toggle = v => onChange(value.includes(v) ? value.filter(x => x !== v) : [...value, v]);
  const text = !picked.length ? allLabel : picked.length <= 2 ? picked.map(labelOf).join(', ') : `${label}: ${picked.length} selected`;

  return <div className={`mselect${picked.length ? ' is-active' : ''}`} ref={box}>
    <button type="button" className="mselect__btn" aria-haspopup="true" aria-expanded={open} aria-controls={id} aria-label={`${label}: ${picked.length ? picked.map(labelOf).join(', ') : allLabel}`} onClick={() => setOpen(o => !o)}>
      <span className="mselect__text">{text}</span><span className="mselect__caret" aria-hidden="true">▾</span>
    </button>
    {open && <div className="mselect__menu" id={id} role="group" aria-label={label}>
      <div className="mselect__head">
        <button type="button" className="mselect__link" onClick={() => onChange(items.map(([k]) => k))}>Select all</button>
        <button type="button" className="mselect__link" disabled={!picked.length} onClick={() => onChange([])}>Clear</button>
      </div>
      {!items.length && <p className="mselect__none">No options</p>}
      {items.map(([k, l]) => <label key={k} className="mselect__opt"><input type="checkbox" checked={value.includes(k)} onChange={() => toggle(k)} /><span>{l}</span></label>)}
    </div>}
  </div>;
}
