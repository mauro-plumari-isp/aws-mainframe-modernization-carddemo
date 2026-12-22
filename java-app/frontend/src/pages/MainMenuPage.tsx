import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import { useAuth } from '../context/AuthContext';
import { MenuOption } from '../types/api';

const DEFAULT_USER_OPTIONS: MenuOption[] = [
  { num: 1, name: 'Account View', program: 'COACTVWC', path: '/accounts/view', adminOnly: false },
  { num: 2, name: 'Account Update', program: 'COACTUPC', path: '/accounts/update', adminOnly: false },
  { num: 3, name: 'Credit Card List', program: 'COCRDLIC', path: '/cards', adminOnly: false },
  { num: 4, name: 'Credit Card View', program: 'COCRDSLC', path: '/cards/view', adminOnly: false },
  { num: 5, name: 'Credit Card Update', program: 'COCRDUPC', path: '/cards/update', adminOnly: false },
  { num: 6, name: 'Transaction List', program: 'COTRN00C', path: '/transactions', adminOnly: false },
  { num: 7, name: 'Transaction View', program: 'COTRN01C', path: '/transactions/view', adminOnly: false },
  { num: 8, name: 'Transaction Add', program: 'COTRN02C', path: '/transactions/add', adminOnly: false },
  { num: 9, name: 'Transaction Reports', program: 'CORPT00C', path: '/reports', adminOnly: false },
  { num: 10, name: 'Bill Payment', program: 'COBIL00C', path: '/bill-payment', adminOnly: false },
];

const PROGRAM_ROUTE_MAP: Record<string, string> = {
  COACTVWC: '/accounts/view',
  COACTUPC: '/accounts/update',
  COCRDLIC: '/cards',
  COCRDSLC: '/cards/view',
  COCRDUPC: '/cards/update',
  COTRN00C: '/transactions',
  COTRN01C: '/transactions/view',
  COTRN02C: '/transactions/add',
  CORPT00C: '/reports',
  COBIL00C: '/bill-payment',
};

export const MainMenuPage: React.FC = () => {
  const [options, setOptions] = useState<MenuOption[]>(DEFAULT_USER_OPTIONS);
  const [selection, setSelection] = useState('');
  const [error, setError] = useState<string | null>(null);
  const { isAdmin, signOut } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    api
      .getMenu()
      .then((res) => {
        if (res.userType === 'U' && res.options.length > 0) {
          setOptions(res.options);
        }
      })
      .catch(() => {
        // Fallback to COMEN02Y defaults
      });
  }, []);

  const openOption = (opt: MenuOption) => {
    setError(null);
    if (opt.adminOnly && !isAdmin) {
      setError('No access - Admin Only option...');
      return;
    }
    const target = PROGRAM_ROUTE_MAP[opt.program] ?? opt.path;
    if (!target || target.startsWith('/pending')) {
      setError(`This option ${opt.name} is coming soon ...`);
      return;
    }
    navigate(target);
  };

  const handleContinue = () => {
    setError(null);
    const num = Number(selection.trim());
    if (!selection.trim() || Number.isNaN(num)) {
      setError('Please enter a valid option number...');
      return;
    }
    const found = options.find((o) => o.num === num);
    if (!found) {
      setError('Please enter a valid option number...');
      return;
    }
    openOption(found);
  };

  const handleExit = () => {
    if (isAdmin) {
      navigate('/admin');
    } else {
      signOut();
      navigate('/signon');
    }
  };

  return (
    <BmsScreen
      tranId="CM00"
      programName="COMEN01C"
      title="Main Menu"
      errorMessage={error}
      pfKeys={[
        {
          key: 'ENTER',
          label: 'Continue',
          testId: 'pf-enter',
          onClick: handleContinue,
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
      <div className="menu-list">
        {options.map((opt) => (
          <button
            key={opt.num}
            type="button"
            className="menu-option-btn"
            data-testid={`menu-option-${opt.num}`}
            onClick={() => openOption(opt)}
          >
            <span className="menu-option-num">{String(opt.num).padStart(2, '0')}</span>
            <span className="menu-option-name">{opt.name}</span>
            <span className="menu-option-pgm">{opt.program}</span>
          </button>
        ))}
      </div>

      <div className="form-section">
        <div className="form-row-inline">
          <div className="field" style={{ maxWidth: 240 }}>
            <label htmlFor="menu-selection">Please select an option :</label>
            <input
              id="menu-selection"
              data-testid="menu-option-input"
              type="text"
              maxLength={2}
              value={selection}
              onChange={(e) => setSelection(e.target.value)}
              placeholder="1 - 10"
              autoFocus
            />
          </div>
        </div>
      </div>
    </BmsScreen>
  );
};
