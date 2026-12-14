import { useState } from 'react';
import { api } from '../../api/index.js';
import { useFetch } from '../../hooks/useFetch.js';
import { Alert, Badge, PageHeader, Table, useConfirm } from '../../components/ui/index.js';

export default function MenuFreeze() {
  const confirm = useConfirm();
  const { data, error, reload } = useFetch(() => api('/menus'), [], []);
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const rows = data || [];

  const set = async (m, frozen) => {
    if (frozen && !(await confirm({ title: 'Freeze this menu?', message: `Freeze ${m.label}? It is hidden from every other user (HM, RC, SC and others), and they cannot view or change anything in it until you unfreeze it.`, confirmLabel: 'Freeze', danger: true }))) return;
    try { setErr(''); setBusy(true); await api(`/menus/${m.key}`, { method: 'PUT', body: { frozen } }); reload(); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  return <>
    <PageHeader title="Menu Freeze" />
    <Alert>{err || error}</Alert>
    <p className="hint">A frozen menu disappears from the sidebar for every other user, and the server refuses its lists and actions until you unfreeze it. You still see and use every menu.</p>
    <section className="panel">
      <Table>
        <thead><tr><th>Menu</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>{rows.map(m => <tr key={m.key}>
          <td>{m.label}</td>
          <td>{m.frozen ? <Badge tone="bad">Frozen</Badge> : <Badge tone="ok">Open</Badge>}</td>
          <td className="actions"><div className="toolbar toolbar--end">
            {m.frozen
              ? <button type="button" className="btn btn--sm" disabled={busy} onClick={() => set(m, false)}>Unfreeze</button>
              : <button type="button" className="btn btn--sm btn--danger" disabled={busy} onClick={() => set(m, true)}>Freeze</button>}
          </div></td>
        </tr>)}</tbody>
      </Table>
    </section>
  </>;
}
