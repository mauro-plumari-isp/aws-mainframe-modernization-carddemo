import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import { useAuth } from '../context/AuthContext';
import { validateSignon } from '../validation/validators';

const CARDDEMO_ASCII = `   +====================================================================+
   |   ____              _ ____                                         |
   |  / ___|__ _ _ __ __| |  _ \\  ___ _ __ ___   ___                    |
   | | |   / _\` | '__/ _\` | | | |/ _ \\ '_ \` _ \\ / _ \\                   |
   | | |__| (_| | | | (_| | |_| |  __/ | | | | | (_) |                  |
   |  \\____\\__,_|_|  \\__,_|____/ \\___|_| |_| |_|\\___/                   |
   +====================================================================+`;

export function SignonScreen() {
  const navigate = useNavigate();
  const { signon } = useAuth();
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const focusField = (id: string) => {
    const el = document.querySelector<HTMLInputElement>(`[data-testid="${id}"]`);
    el?.focus();
  };

  const handleSignon = async () => {
    const vErr = validateSignon(userId, password);
    if (vErr) {
      setErrMsg(vErr.error);
      focusField(vErr.field);
      return;
    }
    setBusy(true);
    setErrMsg('');
    try {
      const user = await signon(userId, password);
      navigate(user.userType === 'A' ? '/admin' : '/menu', { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setErrMsg(err.message);
        if (err.field) focusField(err.field);
      } else {
        setErrMsg('Unable to verify the User ...');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleExit = () => {
    setUserId('');
    setPassword('');
    setErrMsg('Thank you for using CCDA application...');
  };

  return (
    <BmsScreen
      trnName="CC00"
      pgmName="COSGN00C"
      heading="Sign-on Screen"
      errMsg={errMsg}
      onSubmit={handleSignon}
      fkeys={[
        { id: 'ENTER', label: 'ENTER=Sign-on', onClick: handleSignon, variant: 'primary', disabled: busy },
        { id: 'PF3', label: 'F3=Exit', onClick: handleExit },
      ]}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-muted)' }}>
        <span>
          Applid: <strong data-testid="APPLID">CARDDEMO</strong>
        </span>
        <span>
          Sysid: <strong data-testid="SYSID">CICS</strong>
        </span>
      </div>

      <pre className="bms-ascii-art" aria-hidden="true">
        {CARDDEMO_ASCII}
      </pre>

      <div style={{ maxWidth: 420, margin: '8px auto', width: '100%', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
          Type your User ID and Password, then press ENTER:
        </div>

        <div className="bms-field">
          <label className="bms-label" htmlFor="signon-userid">
            User ID :
          </label>
          <input
            id="signon-userid"
            data-testid="USERID"
            className="bms-input"
            maxLength={8}
            autoFocus
            autoComplete="username"
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            style={{ width: 160 }}
          />
          <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>(8 Char)</span>
        </div>

        <div className="bms-field">
          <label className="bms-label" htmlFor="signon-passwd">
            Password :
          </label>
          <input
            id="signon-passwd"
            data-testid="PASSWD"
            type="password"
            className="bms-input"
            maxLength={8}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={{ width: 160 }}
          />
          <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>(8 Char)</span>
        </div>
      </div>
    </BmsScreen>
  );
}
