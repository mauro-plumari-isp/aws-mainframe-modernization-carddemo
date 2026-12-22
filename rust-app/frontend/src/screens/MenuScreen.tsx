import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { ADMIN_MENU, USER_MENU } from '../api/mock';
import { BmsScreen } from '../components/BmsScreen';
import { useAuth } from '../context/AuthContext';
import type { MenuOption } from '../types';
import { validateMenuOption } from '../validation/validators';

interface MenuScreenProps {
  mode: 'user' | 'admin';
}

export function MenuScreen({ mode }: MenuScreenProps) {
  const navigate = useNavigate();
  const { signoff } = useAuth();
  const fallback = mode === 'admin' ? ADMIN_MENU : USER_MENU;
  const [options, setOptions] = useState<MenuOption[]>(fallback.options);
  const [optionInput, setOptionInput] = useState('');
  const [errMsg, setErrMsg] = useState('');

  useEffect(() => {
    let active = true;
    api
      .getMenu()
      .then((res) => {
        if (active && res.options.length > 0) {
          setOptions(res.options);
        }
      })
      .catch(() => {
        // Keep static fallback matching COMEN02Y / COADM02Y if menu fetch fails.
      });
    return () => {
      active = false;
    };
  }, [mode]);

  const handleContinue = () => {
    const vErr = validateMenuOption(
      optionInput,
      options.map((o) => o.num),
    );
    if (vErr) {
      setErrMsg(vErr.error);
      return;
    }
    const chosen = options.find((o) => o.num === Number(optionInput.trim()));
    if (!chosen) {
      setErrMsg('Please enter a valid option number...');
      return;
    }
    setErrMsg('');
    navigate(chosen.route);
  };

  const handleExit = async () => {
    await signoff();
    navigate('/signon', { replace: true });
  };

  const slots = Array.from({ length: 12 }, (_, idx) => {
    const testId = `OPTN${String(idx + 1).padStart(3, '0')}`;
    const opt = options[idx] ?? null;
    return { testId, opt };
  });

  return (
    <BmsScreen
      trnName={mode === 'admin' ? 'CA00' : 'CM00'}
      pgmName={mode === 'admin' ? 'COADM01C' : 'COMEN01C'}
      heading={mode === 'admin' ? 'Admin Menu' : 'Main Menu'}
      errMsg={errMsg}
      onSubmit={handleContinue}
      fkeys={[
        { id: 'ENTER', label: 'ENTER=Continue', onClick: handleContinue, variant: 'primary' },
        { id: 'PF3', label: 'F3=Exit', onClick: handleExit },
      ]}
    >
      <div className="bms-menu-list">
        {slots.map(({ testId, opt }) =>
          opt ? (
            <button
              key={testId}
              type="button"
              data-testid={testId}
              className="bms-menu-item"
              onClick={() => navigate(opt.route)}
            >
              <span style={{ color: 'var(--accent-amber)', fontWeight: 700, minWidth: 28 }}>
                {String(opt.num).padStart(2, '0')}.
              </span>
              <span>{opt.name}</span>
            </button>
          ) : (
            <div key={testId} data-testid={testId} style={{ display: 'none' }} />
          ),
        )}
      </div>

      <div className="bms-menu-prompt">
        <label className="bms-label-sm" htmlFor="menu-option">
          Please select an option :
        </label>
        <input
          id="menu-option"
          data-testid="OPTION"
          className="bms-input"
          maxLength={2}
          autoFocus
          value={optionInput}
          onChange={(e) => setOptionInput(e.target.value)}
          style={{ width: 64, textAlign: 'center' }}
        />
      </div>
    </BmsScreen>
  );
}
