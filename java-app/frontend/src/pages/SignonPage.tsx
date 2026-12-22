import React, { useEffect, useState } from 'react';
import { SIGNON_MESSAGE_KEY } from '../api/client';
import { useNavigate } from 'react-router-dom';
import { BmsScreen } from '../components/BmsScreen';
import { useAuth } from '../context/AuthContext';
import { ApiClientError } from '../types/api';
import { validateSignon } from '../validation/validators';

const ASCII_BANNER = `+========================================+
|%%%%%%%  NATIONAL RESERVE NOTE  %%%%%%%%|
|%(1)  THE UNITED STATES OF KICSLAND (1)%|
|%$$              ___       ********  $$%|
|%$    {x}       (o o)                 $%|
|%$     ******  (  V  )      O N E     $%|
|%(1)          ---m-m---             (1)%|
|%%~~~~~~~~~~~ ONE DOLLAR ~~~~~~~~~~~~~%%|
+========================================+`;

export const SignonPage: React.FC = () => {
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(() => sessionStorage.getItem(SIGNON_MESSAGE_KEY));
  useEffect(() => sessionStorage.removeItem(SIGNON_MESSAGE_KEY), []);
  const [errorField, setErrorField] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const { signIn } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async () => {
    setError(null);
    setErrorField(null);
    setInfo(null);

    const check = validateSignon(userId, password);
    if (!check.valid) {
      setError(check.message ?? 'Invalid input');
      setErrorField(check.field ?? null);
      return;
    }

    setLoading(true);
    try {
      const resp = await signIn(userId, password);
      if (resp.userType === 'A') {
        navigate('/admin');
      } else {
        navigate('/menu');
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
        setErrorField(err.field);
      } else {
        setError('Unable to verify the User ...');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleExit = () => {
    setUserId('');
    setPassword('');
    setError(null);
    setErrorField(null);
    setInfo('Thank you for using CCDA application...');
  };

  return (
    <BmsScreen
      tranId="CC00"
      programName="COSGN00C"
      title="CardDemo Sign-on"
      showSysInfo
      errorMessage={error}
      infoMessage={info}
      pfKeys={[
        {
          key: 'ENTER',
          label: loading ? 'Signing on...' : 'Sign-on',
          testId: 'signon-submit',
          onClick: handleSubmit,
          disabled: loading,
          variant: 'primary',
        },
        {
          key: 'F3',
          label: 'Exit',
          testId: 'pf3',
          onClick: handleExit,
        },
      ]}
    >
      <p style={{ textAlign: 'center', margin: 0, color: 'var(--text-muted)' }}>
        This is a Credit Card Demo Application for Mainframe Modernization
      </p>

      <pre className="ascii-note" aria-label="National Reserve Note banner">
        {ASCII_BANNER}
      </pre>

      <div className="signon-box">
        <p style={{ margin: 0, fontWeight: 600 }}>
          Type your User ID and Password, then press ENTER:
        </p>

        <div className={`field ${errorField === 'userId' ? 'field-error' : ''}`}>
          <label htmlFor="signon-userid">User ID (8 Char)</label>
          <input
            id="signon-userid"
            data-testid="signon-userid"
            type="text"
            maxLength={8}
            autoComplete="username"
            autoFocus
            value={userId}
            onChange={(e) => setUserId(e.target.value.toUpperCase())}
            placeholder="USER0001 or ADMIN001"
          />
        </div>

        <div className={`field ${errorField === 'password' ? 'field-error' : ''}`}>
          <label htmlFor="signon-password">Password (8 Char)</label>
          <input
            id="signon-password"
            data-testid="signon-password"
            type="password"
            maxLength={8}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="PASSWORD"
          />
        </div>
      </div>
    </BmsScreen>
  );
};
