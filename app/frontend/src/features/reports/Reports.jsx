import { useEffect, useMemo, useState } from 'react';
import { api, downloadFile } from '../../api/index.js';
import { firstClass } from '../../lib/status.js';
import { Alert, ClassTabs, Empty, Loading, MultiSelect, PageHeader, Segmented } from '../../components/ui/index.js';

const NO_FILTERS = { district: [], status: [], gender: [], medium: [], community: [], seat: [], seatStatus: [] };
const titleCase = v => String(v).toLowerCase().replace(/(^|[\s-])\S/g, m => m.toUpperCase());
const fmt = v => (typeof v === 'number' ? v.toLocaleString('en-IN') : v === '' || v == null ? '—' : v);

export default function Reports({ user }) {
  const [cls, setCls] = useState(firstClass(user)), [subject, setSubject] = useState('students'), [layout, setLayout] = useState('summary');
  const [rows, setRows] = useState('district'), [cols, setCols] = useState('status'), [filters, setFilters] = useState(NO_FILTERS), [columns, setColumns] = useState([]);
  const [meta, setMeta] = useState(null), [choices, setChoices] = useState({}), [report, setReport] = useState(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false);

  useEffect(() => { api('/reports/options').then(setMeta).catch(e => setErr(e.message)); }, []);
  useEffect(() => { setFilters(NO_FILTERS); setReport(null); api(`/students?class=${cls}&view=all&page=1`).then(d => setChoices({ district: d.districts || [], ...(d.options || {}) })).catch(() => {}); }, [cls]);
  useEffect(() => { setReport(null); if (subject === 'seats') { setLayout('summary'); if (rows === 'seat') setRows('district'); if (cols === 'seat') setCols('status'); } }, [subject]);

  const dims = subject === 'seats' ? meta?.seatDims : meta?.studentDims;
  const qs = useMemo(() => {
    const p = new URLSearchParams({ class: cls, subject, layout });
    if (layout === 'summary') { p.set('rows', rows); if (cols) p.set('cols', cols); } else if (columns.length) p.set('columns', columns.join(','));
    for (const [k, v] of Object.entries(filters)) if (v.length) p.set(k, v.join(','));
    return p.toString();
  }, [cls, subject, layout, rows, cols, columns, filters]);
  useEffect(() => { setReport(null); }, [qs]);

  const run = async () => { try { setBusy(true); setErr(''); setReport(await api(`/reports?${qs}`)); } catch (e) { setErr(e.message); setReport(null); } finally { setBusy(false); } };
  const excel = () => downloadFile(`/reports/excel?${qs}`).catch(e => setErr(e.message));
  const f = (k, label, all, options) => <MultiSelect key={k} label={label} allLabel={all} options={options} value={filters[k]} onChange={v => setFilters(x => ({ ...x, [k]: v }))} />;
  const choice = k => (choices[k] || []).map(v => [v, ['gender', 'medium'].includes(k) ? titleCase(v) : v]);

  return <>
    <PageHeader title="Reports" note="Pick what to report on, how to lay it out and which students or seats to include, then Generate. Download it as Excel." />
    <div className="filters"><ClassTabs user={user} cls={cls} onChange={setCls} /></div>
    <section className="panel report-form">
      <div className="report-row"><span className="report-row__label">Report on</span>
        <Segmented label="Report on" items={[['students', 'Students'], ['seats', 'Seats (vacancies)']]} value={subject} onChange={setSubject} />
        {subject === 'students' && <Segmented label="Layout" items={[['summary', 'Count table'], ['list', 'Student list']]} value={layout} onChange={setLayout} />}
      </div>
      {layout === 'summary' ? <div className="report-row"><span className="report-row__label">Layout</span>
        <label className="report-pick">Rows <select value={rows} onChange={e => { setRows(e.target.value); if (e.target.value === cols) setCols(''); }}>{(dims || []).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label className="report-pick">Columns <select value={cols} onChange={e => setCols(e.target.value)}><option value="">Just the total</option>{(dims || []).filter(([k]) => k !== rows).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      </div> : <div className="report-row"><span className="report-row__label">Columns</span>
        <MultiSelect label="Columns" allLabel="Standard columns" options={meta?.columns || []} value={columns} onChange={setColumns} />
        <span className="hint">Standard: EMIS, name, district, gender, medium, community, rank, seat, status.</span>
      </div>}
      <div className="report-row"><span className="report-row__label">Include</span>
        {f('district', 'District', 'All districts', choices.district || [])}
        {subject === 'students' && f('status', 'Status', 'All statuses', meta?.statuses || [])}
        {f('gender', 'Gender', 'All genders', choice('gender'))}
        {f('medium', 'Medium', 'All mediums', choice('medium'))}
        {f('community', 'Community', 'All communities', choice('community'))}
        {subject === 'students' ? f('seat', 'Seat', 'All seats', choice('seat')) : f('seatStatus', 'Seat status', 'All seat statuses', ['VACANT', 'PENDING', 'RESERVED', 'JOINED'])}
      </div>
      <div className="toolbar toolbar--end">
        <button type="button" className="btn" onClick={() => setFilters(NO_FILTERS)} disabled={busy}>Reset filters</button>
        <button type="button" className="btn btn--primary" onClick={run} disabled={busy || !meta}>{busy ? 'Generating…' : 'Generate report'}</button>
      </div>
    </section>
    <Alert>{err}</Alert>
    {busy && <Loading />}
    {report && <section className="panel">
      <div className="toolbar toolbar--between"><h2 className="report-title">{report.title}</h2>
        <button type="button" className="btn" onClick={excel}>Download Excel</button></div>
      {!report.rows.length ? <Empty>Nothing matches these choices.</Empty> : <div className="table-wrap"><table className="data">
        <thead><tr>{report.header.map((h, i) => <th key={i} className={report.layout === 'summary' && i > 0 ? 'num' : undefined}>{h}</th>)}</tr></thead>
        <tbody>{report.rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={report.layout === 'summary' && j > 0 ? 'num' : undefined}>{fmt(v)}</td>)}</tr>)}</tbody>
        {report.totals && <tfoot><tr>{report.totals.map((v, j) => <th key={j} className={j > 0 ? 'num' : undefined}>{fmt(v)}</th>)}</tr></tfoot>}
      </table></div>}
      <p className="pager__count" role="status">{report.layout === 'list'
        ? <>{report.shown < report.totalRows ? `Showing first ${fmt(report.shown)} of ` : ''}<b>{fmt(report.totalRows)}</b> students{report.shown < report.totalRows ? ' · the Excel file has them all' : ''}</>
        : <><b>{fmt(report.count)}</b> {subject === 'seats' ? 'seats' : 'students'} in {fmt(report.totalRows)} rows</>}</p>
    </section>}
  </>;
}
