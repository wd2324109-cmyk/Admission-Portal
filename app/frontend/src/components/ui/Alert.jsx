import Icon from './Icon.jsx';

const ICONS = { error: 'no', success: 'ok', warning: 'alert', info: 'info' };

export default function Alert({ kind = 'error', children }) {
  if (!children) return null;
  return <div className={`alert alert--${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
    <span className="alert__icon" aria-hidden="true"><Icon n={ICONS[kind] || 'info'} size={18} /></span>
    <div className="alert__body">{children}</div>
  </div>;
}
