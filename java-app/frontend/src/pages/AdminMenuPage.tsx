import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import { useAuth } from '../context/AuthContext';
import { MenuOption } from '../types/api';

const DEFAULT_ADMIN_OPTIONS: MenuOption[] = [
  { num: 1, name: 'User List (Security)', program: 'COUSR00C', path: '/admin/users', adminOnly: true },
  { num: 2, name: 'User Add (Security)', program: 'COUSR01C', path: '/admin/users/add', adminOnly: true },
  { num: 3, name: 'User Update (Security)', program: 'COUSR02C', path: '/admin/users/update', adminOnly: true },
  { num: 4, name: 'User Delete (Security)', program: 'COUSR03C', path: '/admin/users/delete', adminOnly: true },
  { num: 5, name: 'Batch Jobs & Reports', program: 'BATCHMGR', path: '/admin/batch', adminOnly: true },
];

const ADMIN_PROGRAM_MAP: Record<string, string> = {
  COUSR00C: '/admin/users',
  COUSR01C: '/admin/users/add',
  COUSR02C: '/admin/users/update',
  COUSR03C: '/admin/users/delete',
  BATCHMGR: '/admin/batch',
  JCL: '/admin/batch',
};

export const AdminMenuPage: React.FC = () => {
  const [options, setOptions] = useState<MenuOption[]>(DEFAULT_ADMIN_OPTIONS);
  const [selection, setSelection] = useState('');
  const [error, setError] = useState<string | null>(null);
  const { signOut } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    api
      .getMenu()
      .then((res) => {
        if (res.userType === 'A' && res.options.length > 0) {
          const hasBatch = res.options.some((o) => o.path === '/admin/batch' || o.program === 'BATCHMGR');
          const mapped = res.options.filter(
            (o) => !o.program.startsWith('COTRT'),
          );
          if (!hasBatch) {
            mapped.push({
              num: mapped.length + 1,
              name: 'Batch Jobs & Reports',
              program: 'BATCHMGR',
              path: '/admin/batch',
              adminOnly: true,
            });
          }
          setOptions(mapped);
        }
      })
      .catch(() => {
        // fallback to defaults
      });
  }, []);

  const openOption = (opt: MenuOption) => {
    setError(null);
    const target = ADMIN_PROGRAM_MAP[opt.program] ?? opt.path;
    if (!target) {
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
    signOut();
    navigate('/signon');
  };

  return (
    <BmsScreen
      tranId="CA00"
      programName="COADM01C"
      title="Admin Menu"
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
            <label htmlFor="admin-menu-selection">Please select an option :</label>
            <input
              id="admin-menu-selection"
              data-testid="menu-option-input"
              type="text"
              maxLength={2}
              value={selection}
              onChange={(e) => setSelection(e.target.value)}
              placeholder={`1 - ${options.length}`}
              autoFocus
            />
          </div>
        </div>
      </div>
    </BmsScreen>
  );
};
