import { useEffect, useState } from 'react';
import { api } from '../../api/index.js';
import { Alert, Modal, useConfirm } from '../../components/ui/index.js';

const EMPTY = { emis: '', name: '', dob: '', gender: '', medium: '', community: '', district: '', block: '', udise: '', schoolname: '', fatherName: '', motherName: '',
  phone: '', address: '', pincode: '', disabilityStatus: false, disabilityDesc: '', orank: '', status: '1A', selectedCategory: '', remark2: '' };
const U = v => String(v ?? '').trim().toUpperCase();

export default function AddStudentModal({ cls, onClose, onAdded }) {
  const confirm = useConfirm();
  const [c, setC] = useState(null), [f, setF] = useState(EMPTY), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { api(`/admin/${cls}/choices`).then(setC).catch(e => setErr(e.message)); }, [cls]);
  const set = k => e => { const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value; setF(x => ({ ...x, [k]: v, ...(['district', 'gender', 'medium', 'status'].includes(k) ? { remark2: '' } : {}) })); };

  const seats = (c?.freeSeats || []).filter(s => U(s.district) === U(f.district) && U(s.gender) === U(f.gender) && U(s.medium) === U(f.medium));
  const seat = seats.find(s => s.ref === f.remark2);

  const save = async () => {
    const missing = [['emis', 'EMIS'], ['name', 'Name'], ['gender', 'Gender'], ['medium', 'Medium'], ['community', 'Community'], ['district', 'District']].filter(([k]) => !String(f[k]).trim()).map(([, l]) => l);
    if (f.status === '1A' && !f.selectedCategory) missing.push('Seat category');
    if (missing.length) return setErr(`Fill in: ${missing.join(', ')}`);
    const lines = [`EMIS ${f.emis} · ${U(f.name)}`, `${f.gender} · ${f.medium} · ${f.community} · ${U(f.district)}`,
      `Status: ${f.status === '1A' ? 'Waiting' : 'Not listed (not shown in the portal)'}${f.selectedCategory ? ' · Seat category ' + f.selectedCategory : ''}${f.orank ? ' · Rank ' + f.orank : ''}`,
      seat ? `Seat: ${seat.ref} at ${seat.school} (becomes Pending for this student)` : 'Seat: none linked'];
    if (!(await confirm({ title: `Add this student to class ${cls}?`, message: lines.join('\n') + '\n\nThis is recorded in the change history.', confirmLabel: 'Add student' }))) return;
    try {
      setBusy(true); setErr('');
      const r = await api(`/admin/${cls}/students`, { method: 'POST', body: f });
      onAdded?.(r); onClose();
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  const field = (k, label, el) => <div className="field" key={k}><label htmlFor={`as-${k}`}>{label}</label>{el}</div>;
  const input = (k, label, props = {}) => field(k, label, <input id={`as-${k}`} value={f[k]} onChange={set(k)} disabled={busy} {...props} />);
  const select = (k, label, opts, blank = '—') => field(k, label, <select id={`as-${k}`} value={f[k]} onChange={set(k)} disabled={busy}><option value="">{blank}</option>{opts.map(o => Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o} value={o}>{o}</option>)}</select>);

  return <Modal title={`Add student · Class ${cls}`} width={760} onClose={onClose}
    footer={<><button type="button" className="btn" onClick={onClose} disabled={busy}>Cancel</button>
      <button type="button" className="btn btn--primary" onClick={save} disabled={busy || !c}>{busy ? 'Adding…' : 'Add student'}</button></>}>
    {!c && !err && <p className="muted">Loading…</p>}
    <Alert>{err}</Alert>
    {c && <>
      <h3 className="form-section">Student</h3>
      <div className="edit-grid">
        {input('emis', 'EMIS *', { inputMode: 'numeric', maxLength: 10 })}
        {input('name', 'Name *', { maxLength: 100 })}
        {input('dob', 'Date of birth (DD-MM-YYYY)', { maxLength: 10 })}
        {select('gender', 'Gender *', c.genders)}
        {select('medium', 'Medium *', c.mediums)}
        {select('community', 'Community *', c.communities)}
        {input('fatherName', "Father's name", { maxLength: 100 })}
        {input('motherName', "Mother's name", { maxLength: 100 })}
        {input('phone', 'Phone', { inputMode: 'numeric', maxLength: 10 })}
        {input('address', 'Address', { maxLength: 300 })}
        {input('pincode', 'Pincode', { inputMode: 'numeric', maxLength: 6 })}
        {field('disabilityStatus', 'Disability (PWD)', <label className="check"><input id="as-disabilityStatus" type="checkbox" checked={f.disabilityStatus} onChange={set('disabilityStatus')} disabled={busy} /> Yes</label>)}
        {f.disabilityStatus && input('disabilityDesc', 'Disability details', { maxLength: 200 })}
      </div>
      <h3 className="form-section">Current school</h3>
      <div className="edit-grid">
        {field('district', 'District *', <><input id="as-district" list="as-districts" value={f.district} onChange={set('district')} disabled={busy} /><datalist id="as-districts">{c.districts.map(d => <option key={d} value={d} />)}</datalist></>)}
        {input('block', 'Block', { maxLength: 60 })}
        {input('udise', 'School UDISE', { inputMode: 'numeric', maxLength: 11 })}
        {input('schoolname', 'School name', { maxLength: 200 })}
      </div>
      <h3 className="form-section">Selection</h3>
      <div className="edit-grid">
        {select('status', 'Status', [['1A', 'Waiting'], ['', 'Not listed']], null)}
        {input('orank', 'Rank', { inputMode: 'numeric', maxLength: 7 })}
        {select('selectedCategory', `Seat category${f.status === '1A' ? ' *' : ''}`, c.seatCategories)}
        {f.status === '1A' && select('remark2', 'Seat (optional)', seats.map(s => [s.ref, `${s.ref} · ${s.school}${U(s.status) === 'PENDING' ? ' (Pending, unlinked)' : ''}`]),
          !f.district || !f.gender || !f.medium ? 'Pick district, gender, medium first' : seats.length ? 'No seat yet' : 'No free seat fits')}
      </div>
      <p className="hint">A Waiting student's seat is set to Pending for them; the HM can then mark them Selected. "Not listed" keeps the student out of the portal lists.</p>
    </>}
  </Modal>;
}
