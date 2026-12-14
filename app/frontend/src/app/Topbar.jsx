import { ROLE_NAME, scopeOf, displayName } from '../lib/status.js';
import { useState } from 'react';
import { api, setToken, saveUser } from '../api/index.js';
import { ThemeToggle } from '../components/ui/index.js';

function RoleSwitch({ user, onSwitch }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  if (!(user.roles?.length > 1)) return null;
  const change = async role => {
    try { setBusy(true); setErr(''); const r = await api('/auth/role', { method: 'POST', body: { role } }); setToken(r.token); saveUser(r.user); onSwitch(r.user); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return <label className="role-switch" title={err || 'Change the role you are working as'}>
    <span className="role-switch__label">Acting as</span>
    <select aria-label="Acting as" value={user.role} disabled={busy} onChange={e => change(e.target.value)}>
      {user.roles.map(r => <option key={r.role} value={r.role}>{ROLE_NAME[r.role] || r.role}</option>)}
    </select>
    {err && <span className="role-switch__err" role="alert">{err}</span>}
  </label>;
}

export default function Topbar({ user, route, menuOpen, onMenu, onSwitchRole }) {
  return <header className="topbar">
    <div className="topbar__left">
      <button type="button" className="menu-toggle" aria-label="Open navigation" aria-expanded={menuOpen} aria-controls="app-sidebar" onClick={onMenu}><span /><span /><span /></button>
      <nav className="crumbs" aria-label="Breadcrumb"><span>Admission Management System</span><span aria-hidden="true">/</span><span>{route.section}</span><span aria-hidden="true">/</span><b aria-current="page">{route.label}</b></nav>
      <b className="crumbs-short">{route.label}</b>
    </div>
    <div className="topbar__right">
      <RoleSwitch user={user} onSwitch={onSwitchRole} />
      <ThemeToggle />
      <div className="scope-chip"><span className="status-dot" aria-hidden="true" />{scopeOf(user)}</div>
      <div className="topbar__user"><div className="avatar avatar--sm" aria-hidden="true">{(displayName(user) || 'U')[0]}</div><div><strong>{displayName(user)}</strong><small>{ROLE_NAME[user.role] || user.role}</small></div></div>
    </div>
  </header>;
}
