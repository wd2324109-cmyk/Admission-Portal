import { useEffect, useState } from 'react';
import { api } from '../../api/index.js';
import { Alert, Modal, useConfirm } from '../../components/ui/index.js';

const EMPTY = { district: '', school: '', udise: '', schoolName: '', udiseType: 'DMS', gender: '', medium: '', community: '', count: '1', remarks: '' };
const U = v => String(v ?? '').trim().toUpperCase();

export default function AddSeatsModal({ cls, onClose, onAdded }) {
  const confirm = useConfirm();
  const [c, setC] = useState(null), [f, setF] = useState(EMPTY), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [done, setDone] = useState(null);
  useEffect(() => { api(`/admin/${cls}/choices`).then(setC).catch(e => setErr(e.message)); }, [cls]);
  const set = k => e => setF(x => ({ ...x, [k]: e.target.value }));

  const schools = (c?.schools || []).filter(s => !f.district || U(s.district) === U(f.district));
  const pickSchool = e => {
    const v = e.target.value, s = schools.find(x => x.udise === v);
    setF(x => ({ ...x, school: v, ...(s ? { udise: s.udise, schoolName: s.name, udiseType: s.type || 'DMS', district: s.district } : { udise: '', schoolName: '' }) }));
  };
  const isNew = f.school === 'NEW';

  const save = async () => {
    const missing = [['district', 'District'], ['udise', 'School UDISE'], ['schoolName', 'School name'], ['gender', 'Gender'], ['medium', 'Medium'], ['community', 'Seat category']].filter(([k]) => !String(f[k]).trim()).map(([, l]) => l);
    if (missing.length) return setErr(`Fill in: ${missing.join(', ')}`);
    const n = +f.count, kind = `${f.gender === 'Girl' ? 'Girls' : 'Boys'}-${f.medium}-${f.community}`;
    if (!(await confirm({ title: `Add ${n} vacanc${n === 1 ? 'y' : 'ies'} to class ${cls}?`,
      message: `${n} × ${kind}\n${f.schoolName} (UDISE ${f.udise})\n${U(f.district)}\n\nEach seat gets the next reference number (e.g. ${kind}-10177) and starts as Vacant.`, confirmLabel: 'Add vacancies' }))) return;
    try {
      setBusy(true); setErr('');
      const r = await api(`/admin/${cls}/seats`, { method: 'POST', body: { ...f, count: n } });
      setDone(r.refs); onAdded?.(r);
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  const field = (k, label, el) => <div className="field" key={k}><label htmlFor={`av-${k}`}>{label}</label>{el}</div>;
  const select = (k, label, opts) => field(k, label, <select id={`av-${k}`} value={f[k]} onChange={set(k)} disabled={busy}><option value="">—</option>{opts.map(o => <option key={o} value={o}>{o}</option>)}</select>);

  if (done) return <Modal title="Vacancies added" width={560} onClose={onClose} footer={<button type="button" className="btn btn--primary" onClick={onClose}>Done</button>}>
    <Alert kind="success">{done.length} vacancy{done.length === 1 ? 'y was' : 'ies were'} added as Vacant.</Alert>
    <p className="hint">Seat references:</p><p>{done.join(', ')}</p>
  </Modal>;

  return <Modal title={`Add vacancy · Class ${cls}`} width={720} onClose={onClose}
    footer={<><button type="button" className="btn" onClick={onClose} disabled={busy}>Cancel</button>
      <button type="button" className="btn btn--primary" onClick={save} disabled={busy || !c}>{busy ? 'Adding…' : 'Add vacancies'}</button></>}>
    {!c && !err && <p className="muted">Loading…</p>}
    <Alert>{err}</Alert>
    {c && <>
      <h3 className="form-section">School</h3>
      <div className="edit-grid">
        {field('district', 'District *', <><input id="av-district" list="av-districts" value={f.district} onChange={e => setF(x => ({ ...x, district: e.target.value, school: '', udise: '', schoolName: '' }))} disabled={busy} /><datalist id="av-districts">{c.districts.map(d => <option key={d} value={d} />)}</datalist></>)}
        {field('school', 'School *', <select id="av-school" value={f.school} onChange={pickSchool} disabled={busy}>
          <option value="">—</option>{schools.map(s => <option key={s.udise} value={s.udise}>{s.name} ({s.udise})</option>)}<option value="NEW">+ A school not listed here</option></select>)}
        {isNew && field('udise', 'School UDISE *', <input id="av-udise" inputMode="numeric" maxLength={11} value={f.udise} onChange={set('udise')} disabled={busy} />)}
        {isNew && field('schoolName', 'School name *', <input id="av-schoolName" maxLength={200} value={f.schoolName} onChange={set('schoolName')} disabled={busy} />)}
      </div>
      <h3 className="form-section">Seats</h3>
      <div className="edit-grid">
        {select('gender', 'Gender *', c.genders)}
        {select('medium', 'Medium *', c.mediums)}
        {select('community', 'Seat category *', c.seatCategories)}
        {field('count', 'Number of seats *', <input id="av-count" type="number" min={1} max={50} value={f.count} onChange={set('count')} disabled={busy} />)}
        {field('remarks', 'Remarks', <input id="av-remarks" maxLength={200} value={f.remarks} onChange={set('remarks')} disabled={busy} />)}
      </div>
    </>}
  </Modal>;
}
