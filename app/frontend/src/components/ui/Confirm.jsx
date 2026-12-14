import { createContext, useCallback, useContext, useState } from 'react';
import Modal from './Modal.jsx';
import Icon from './Icon.jsx';

const Ctx = createContext(null);

export function ConfirmProvider({ children }) {
  const [req, setReq] = useState(null);
  const confirm = useCallback(opts => new Promise(res => setReq({ ...opts, res })), []);
  const answer = ok => { req.res(ok); setReq(null); };
  return <Ctx.Provider value={confirm}>{children}
    {req && <Modal role="alertdialog" width={480} className="modal--confirm" onClose={() => answer(false)}
      footer={<>
        <button type="button" className="btn" autoFocus={!!req.danger} onClick={() => answer(false)}>Cancel</button>
        <button type="button" className={`btn ${req.danger ? 'btn--danger' : 'btn--primary'}`} autoFocus={!req.danger} onClick={() => answer(true)}>{req.confirmLabel || 'Confirm'}</button>
      </>}>
      <div className={`confirm ${req.danger ? 'confirm--danger' : ''}`}>
        <span className="confirm__icon" aria-hidden="true"><Icon n={req.danger ? 'alert' : 'info'} size={22} /></span>
        <div className="confirm__copy">
          <h2 className="confirm__title">{req.title || 'Please confirm'}</h2>
          <p className="preline">{req.message}</p>
        </div>
      </div>
    </Modal>}
  </Ctx.Provider>;
}

export const useConfirm = () => useContext(Ctx);
