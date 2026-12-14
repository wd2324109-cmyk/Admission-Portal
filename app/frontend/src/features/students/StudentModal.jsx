import { useEffect, useState } from 'react';
import { api } from '../../api/index.js';
import { LETTER_KINDS, stageOf } from '../../lib/status.js';
import { Alert, Icon, Modal, useConfirm } from '../../components/ui/index.js';
import { FileDrop } from '../../components/files/index.js';
import StatusBadge from './StatusBadge.jsx';
import StudentProfile from './StudentProfile.jsx';

const NO_LETTERS = { HM: null, STUDENT: null, TC: null };

const isTcStep = a => a.key.startsWith('TC_');

export default function StudentModal({ cls, id, user, onClose, onChange, mode = 'students' }) {
  const confirm = useConfirm();
  const [s, setS] = useState(null), [err, setErr] = useState(''), [remarks, setRemarks] = useState(''), [ov, setOv] = useState({ code: '', remarks: '' }), [busy, setBusy] = useState(false), [letters, setLetters] = useState(NO_LETTERS);

  const load = () => api(`/students/${cls}/${id}`).then(x => { setS(x); setOv(o => ({ ...o, code: '' })); }).catch(e => setErr(e.message));
  useEffect(() => { load(); }, [cls, id]);

  if (!s) return <Modal title="Student record" onClose={onClose}>{err ? <Alert>{err}</Alert> : <p className="muted">Loading…</p>}</Modal>;

  const expect = () => ({ code: s.statusCode || '', tag2: s.state?.tag2 || '', tag1: s.state?.tag1 || '' });
  const run = async (fn, { close = false } = {}) => { try { setBusy(true); await fn(); setErr(''); setRemarks(''); if (close) { onChange(); onClose(); return; } await load(); onChange(); } catch (e) { setErr(e.message); await load(); onChange(); } finally { setBusy(false); } };

  const go = async a => {
    const need = a.letters || [], isTc = a.key === 'TC_REQUEST';
    if (a.needsLetter) {
      const miss = need.find(k => !letters[k]);
      if (miss) return setErr(`Upload the ${LETTER_KINDS[miss]} (PDF, JPG or PNG, under 3 MB) before submitting`);
    }
    if (isTc && !(await confirm({ title: 'Request a TC?', message: `Request a TC for ${s.name} with the TC request letter you added?\n\nThe request goes to the Regional Coordinator, then the State Coordinator, then Enrollment. Once submitted, the letter cannot be edited.`, confirmLabel: 'Request TC' }))) return;
    if (a.key === 'WILLING' && !(await confirm({ title: 'Mark as Selected?', message: `Mark ${s.name} as Selected?\n\nA vacant seat in your district is reserved for the student now. Only the admin can undo this.`, confirmLabel: 'Selected' }))) return;
    if (a.key === 'RECONSIDER' && !(await confirm({ title: 'Request reconsideration?', message: `Look for a vacant seat for ${s.name} in ${s.district || 'the student\'s district'} (${s.gender} / ${s.medium} / ${s.selectedCategory || s.community})?\n\nIf one is free, it is kept for the student and the student is back to Waiting, so you can mark Selected again. If none is free, nothing changes.`, confirmLabel: 'Request' }))) return;
    if (a.key === 'JOINED_HM' && !(await confirm({ title: 'Mark as joined?', message: `Confirm that ${s.name} has been relieved and has joined your school. This takes the seat.`, confirmLabel: 'Joined' }))) return;
    if (a.needsLetter && !isTc && !(await confirm({ title: 'Submit with letters?', message: `Submit "${a.label}" with the two letters?\n\nOnce submitted, the letters cannot be edited.`, confirmLabel: 'Submit' }))) return;
    run(async () => {
      const send = extra => api(`/students/${cls}/${id}/action`, { method: 'POST', body: { action: a.key, remarks, expect: expect(), ...extra, ...(a.needsLetter ? { letters: Object.fromEntries(need.map(k => [k, { fileName: letters[k].name, fileData: letters[k].data }])) } : {}) } });
      try { await send({}); }
      catch (e) {
        if (e.code !== 'BETTER_RANK_WAITING') throw e;
        if (!(await confirm({ title: 'Better-ranked students are waiting', message: `${e.message}\n\nThey should normally be decided first. Select ${s.name} anyway?`, confirmLabel: 'Select anyway', danger: true }))) throw new Error('Nothing was changed. Decide the better-ranked students first.');
        await send({ confirmRank: true });
      }
      setLetters(NO_LETTERS);
    }, { close: true });
  };

  const correct = async () => {
    if (!ov.code) return setErr('Choose the next status');
    if (!ov.remarks.trim()) return setErr('Enter the reason for the correction');
    if (!(await confirm({ title: 'Apply correction?', message: `Move ${s.name} to \"${stageOf(ov.code)}\"? The seat and the logs are updated.`, confirmLabel: 'Apply correction', danger: true }))) return;
    run(async () => { await api(`/students/${cls}/${id}/override`, { method: 'POST', body: { ...ov, expect: expect() } }); setOv(o => ({ ...o, remarks: '' })); }, { close: true });
  };

  const tcWait = a => a.key === 'TC_REQUEST' && !((a.letters || []).every(k => letters[k]) && remarks.trim());
  const tcMode = mode === 'tc', acts = s.actions.filter(a => tcMode === isTcStep(a)), needsRemarks = acts.some(a => a.needsRemarks), need = acts.find(a => a.needsLetter)?.letters || [], admin = user.role === 'SUPER_ADMIN' && !tcMode, next = s.nextStatuses || [];

  const header = titleId => <>
    <div className="dialog__avatar" aria-hidden="true">{(s.name || '?')[0]}</div>
    <div className="dialog__titles">
      <div className="dialog__row"><h2 id={titleId}>{s.name}</h2><StatusBadge r={s} /></div>
      <p className="dialog__sub">EMIS {s.emis} · Class {s.classLevel}{s.batch ? ` · Batch-${s.batch}` : ''}{s.district ? ` · ${s.district}` : ''}</p>
    </div>
  </>;

  return <Modal header={header} className="modal--record" width={820} onClose={onClose} footer={<button type="button" className="btn" onClick={onClose}>Close</button>}>
    <div className="record">
      {s.blockedReason && tcMode && <Alert kind="warning">{s.blockedReason}</Alert>}
      {acts.length > 0 && <section className="sheet sheet--action"><h3 className="sheet__title">{tcMode ? 'TC request' : 'Next step'}</h3>
        {need.length > 0 && <div className="letters">
          {need.map(k => <div className="letters__row" key={k}>
            <span className="doccard__label">{LETTER_KINDS[k]}</span>
            <FileDrop value={letters[k]} onChange={f => setLetters(x => ({ ...x, [k]: f }))} onError={setErr} label={LETTER_KINDS[k]} compact />
          </div>)}
        </div>}
        {needsRemarks && <textarea rows="2" aria-label="Remarks" value={remarks} onChange={e => setRemarks(e.target.value)} />}
        {acts.some(tcWait) && <p className="hint">To request a TC, add a note and attach the TC letter.</p>}
        <div className="toolbar">{acts.map(a => <button key={a.key} type="button" className={`btn ${/^NOT_|REJECT/.test(a.key) ? 'btn--danger' : 'btn--primary'}`} disabled={busy || tcWait(a)} onClick={() => go(a)}>{a.label}</button>)}</div>
      </section>}

      <Alert>{err}</Alert>

      <StudentProfile s={s} cls={cls} id={id} />

      {admin && next.length > 0 && <section className="sheet sheet--danger"><h3 className="sheet__title">Correction <span className="sheet__tag">Super admin · only the next status is offered</span></h3>
        <textarea rows="2" aria-label="Reason for the correction (required)" value={ov.remarks} onChange={e => setOv({ ...ov, remarks: e.target.value })} />
        <div className="toolbar"><select aria-label="Next status" value={ov.code} onChange={e => setOv({ ...ov, code: e.target.value })}><option value="">Choose next status</option>{next.map(n => <option key={n.code} value={n.code}>{n.label}</option>)}</select>
          <button type="button" className="btn btn--danger" disabled={busy || !ov.code || !ov.remarks.trim()} title={!ov.remarks.trim() ? 'Enter the reason for the correction first' : undefined} onClick={correct}>Apply correction</button></div>
      </section>}

      {admin && <section className="sheet"><h3 className="sheet__title">History</h3>
        {s.logs.length ? <ul className="hist">{s.logs.map(l => <li key={l.id}>
          <div className="hist__change">{stageOf(l.before)} <Icon n="chevR" size={14} /> {l.after ? stageOf(l.after) : 'none'}</div>
          <div className="hist__meta">{new Date(l.at).toLocaleString()} · {l.by}</div>
          {l.remarks && <div className="hist__note">{l.remarks}</div>}
        </li>)}</ul> : <p className="muted">No changes recorded.</p>}
      </section>}
    </div>
  </Modal>;
}
