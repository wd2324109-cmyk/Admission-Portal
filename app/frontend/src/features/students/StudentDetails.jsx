import { useEffect, useState } from 'react';
import { api, downloadFile } from '../../api/index.js';
import { useDebounced } from '../../hooks/useDebounced.js';
import { useFetch } from '../../hooks/useFetch.js';
import { usePage } from '../../hooks/usePage.js';
import { useSort } from '../../hooks/useSort.js';
import { ALL_CODES, CODE, firstClass, tabsFor } from '../../lib/status.js';
import { Alert, ClassTabs, Empty, Loading, MultiSelect, PageHeader, Pager, Segmented, Table } from '../../components/ui/index.js';
import StatusBadge from './StatusBadge.jsx';
import StudentModal from './StudentModal.jsx';
import AddStudentModal from '../admin/AddStudentModal.jsx';

const EMPTY = { rows: [], pages: 1 };
const COL_FILTERS = [['gender', 'Gender', 'All genders'], ['medium', 'Medium', 'All mediums'], ['community', 'Community', 'All communities'], ['seat', 'Seat', 'All seats']];
const NO_FILTERS = { gender: [], medium: [], community: [], seat: [] };
const titleCase = v => String(v).toLowerCase().replace(/(^|[\s-])\S/g, m => m.toUpperCase());
const TITLED = new Set(['gender', 'medium']);
const qsList = (k, vals) => (vals.length ? `&${k}=${encodeURIComponent(vals.join(','))}` : '');

export default function StudentDetails({ user }) {
  const dms = user.role === 'DISTRICT';
  const [cls, setCls] = useState(firstClass(user)), [tab, setTab] = useState('all'), [status, setStatus] = useState([]), [search, setSearch] = useState(''), [district, setDistrict] = useState([]), [districts, setDistricts] = useState([]);
  const [open, setOpen] = useState(null), [adding, setAdding] = useState(false), [dlErr, setDlErr] = useState(''), [cols, setCols] = useState(NO_FILTERS), [options, setOptions] = useState({});
  const colQs = Object.entries(cols).map(([k, v]) => qsList(k, v)).join('') + qsList('status', status) + qsList('district', district);
  const q = useDebounced(search), [sort, toggleSort, sortQs] = useSort(), [page, setPage] = usePage(cls, tab, q, sort, colQs);
  const multiDistrict = user.role === 'STATE' || user.role === 'SUPER_ADMIN';
  const { data, error, loading, reload } = useFetch(() => api(`/students?class=${cls}&view=${tab}&search=${encodeURIComponent(q)}${colQs}&page=${page}${sortQs}`), [sortQs, cls, tab, q, colQs, page], EMPTY);
  useEffect(() => { if (data.districts) setDistricts(data.districts); if (data.options) setOptions(data.options); }, [data]);
  useEffect(() => { setCols(NO_FILTERS); }, [cls]);
  const filtered = Object.values(cols).some(v => v.length) || status.length || district.length || search;
  const clear = () => { setCols(NO_FILTERS); setStatus([]); setDistrict([]); setSearch(''); };
  const tabs = tabsFor(user);

  return <>
    <PageHeader title="Student Details" />
    <div className="filters"><ClassTabs user={user} cls={cls} onChange={setCls} /></div>
    <div className="filters"><Segmented label="Status group" items={tabs} value={tab} onChange={setTab} /></div>
    <section className="panel">
      <div className="toolbar">
        <input className="grow" type="search" aria-label="Search name / EMIS" value={search} onChange={e => setSearch(e.target.value)} />
        {multiDistrict && <MultiSelect label="District" allLabel="All districts" options={districts} value={district} onChange={setDistrict} />}
        {!dms && <MultiSelect label="Status" allLabel="All statuses" options={ALL_CODES.filter(Boolean).map(c => [c, CODE[c]])} value={status} onChange={setStatus} />}
        {COL_FILTERS.map(([k, label, all]) => <MultiSelect key={k} label={label} allLabel={all} options={(options[k] || []).map(v => [v, TITLED.has(k) ? titleCase(v) : v])} value={cols[k]} onChange={vals => setCols(c => ({ ...c, [k]: vals }))} />)}
        {filtered && <button type="button" className="btn" onClick={clear}>Clear filters</button>}
        {user.role === 'SUPER_ADMIN' && <button type="button" className="btn btn--primary" onClick={() => setAdding(true)}>Add student</button>}
        <button type="button" className="btn" onClick={() => downloadFile(`/export/master?class=${cls}`).catch(e => setDlErr(e.message))}>Download Excel</button>
      </div>
      <Alert>{error || dlErr}</Alert>
      <Table sort={sort} onSort={toggleSort}>
        <thead><tr><th data-sort="emis">EMIS</th><th data-sort="name">Name</th><th data-sort="district">District</th><th data-sort="gender">Gender</th><th data-sort="medium">Medium</th><th data-sort="community">Comm.</th><th data-sort="rank">Rank</th><th data-sort="seat">Seat</th><th data-sort="status">Admit status</th><th><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>{data.rows.map(r => <tr key={r.id}>
          <td>{r.emis}</td><td>{r.name}</td><td>{r.district}</td><td>{r.gender || '—'}</td><td>{r.medium || '—'}</td><td>{r.community}</td><td>{r.orank ?? '—'}</td><td>{r.selectedCategory || '—'}</td>
          <td><StatusBadge r={r} /></td>
          <td className="actions"><button type="button" className="btn btn--sm" aria-label={`View ${r.name}`} onClick={() => setOpen(r.id)}>View</button></td>
        </tr>)}</tbody>
      </Table>
      {loading && !error && <Loading />}
      {!loading && !data.rows.length && !error && <Empty>No students in this view.</Empty>}
      <Pager page={page} pages={data.pages} total={data.total} onPage={setPage} />
    </section>
    {adding && <AddStudentModal cls={cls} onClose={() => setAdding(false)} onAdded={reload} />}
    {open && <StudentModal cls={cls} id={open} user={user} onClose={() => setOpen(null)} onChange={reload} />}
  </>;
}
