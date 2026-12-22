import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useAuth } from '../context/AuthContext';

export interface FunctionKeyDef {
  id: 'ENTER' | 'PF3' | 'PF4' | 'PF5' | 'PF7' | 'PF8' | 'PF12';
  label: string;
  onClick: () => void;
  variant?: 'default' | 'primary' | 'danger';
  hidden?: boolean;
  disabled?: boolean;
}

interface BmsScreenProps {
  trnName: string;
  pgmName: string;
  heading: string;
  pageNumber?: number;
  pageTestId?: 'PAGENO' | 'PAGENUM';
  infoMsg?: string;
  showInfoMsg?: boolean;
  errMsg?: string;
  errIsSuccess?: boolean;
  fkeys: FunctionKeyDef[];
  onSubmit?: () => void;
  children: ReactNode;
}

function formatCurDate(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const yy = String(d.getFullYear()).slice(-2);
  return `${mm}/${dd}/${yy}`;
}

function formatCurTime(d: Date): string {
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function BmsScreen({
  trnName,
  pgmName,
  heading,
  pageNumber,
  pageTestId,
  infoMsg,
  errMsg,
  errIsSuccess = false,
  fkeys,
  onSubmit,
  children,
}: BmsScreenProps) {
  const { user } = useAuth();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const keyMap: Record<string, FunctionKeyDef['id']> = {
      F3: 'PF3',
      F4: 'PF4',
      F5: 'PF5',
      F7: 'PF7',
      F8: 'PF8',
      F12: 'PF12',
    };
    const handler = (e: KeyboardEvent) => {
      const mapped = keyMap[e.key];
      if (!mapped) return;
      const def = fkeys.find((k) => k.id === mapped && !k.hidden && !k.disabled);
      if (def) {
        e.preventDefault();
        def.onClick();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [fkeys]);

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (onSubmit) {
      onSubmit();
    } else {
      const enterKey = fkeys.find((k) => k.id === 'ENTER' && !k.hidden && !k.disabled);
      enterKey?.onClick();
    }
  };

  return (
    <div className="bms-viewport">
      <form className="bms-terminal" onSubmit={handleFormSubmit} noValidate>
        <header className="bms-header">
          <div className="bms-header-left">
            <div>
              <span className="bms-meta-label">Tran:</span>
              <span className="bms-meta-val" data-testid="TRNNAME">
                {trnName}
              </span>
            </div>
            <div>
              <span className="bms-meta-label">Prog:</span>
              <span className="bms-meta-val" data-testid="PGMNAME">
                {pgmName}
              </span>
            </div>
          </div>

          <div className="bms-header-center">
            <div className="bms-title01" data-testid="TITLE01">
              AWS Mainframe Modernization
            </div>
            <div className="bms-title02" data-testid="TITLE02">
              CardDemo
            </div>
          </div>

          <div className="bms-header-right">
            <div>
              <span className="bms-meta-label">Date:</span>
              <span className="bms-meta-val" data-testid="CURDATE">
                {formatCurDate(now)}
              </span>
            </div>
            <div>
              <span className="bms-meta-label">Time:</span>
              <span className="bms-meta-val" data-testid="CURTIME">
                {formatCurTime(now)}
              </span>
            </div>
          </div>
        </header>

        <div className="bms-subbar">
          <span className="bms-screen-heading">{heading}</span>
          {pageNumber !== undefined && pageTestId && (
            <span className="bms-page-num">
              Page:{' '}
              <span data-testid={pageTestId}>{pageNumber}</span>
            </span>
          )}
        </div>

        <main className="bms-body">{children}</main>

        <div className="bms-messages">
          {infoMsg && (
            <div className="bms-infomsg" data-testid="INFOMSG">
              {infoMsg}
            </div>
          )}
          <div
            className={`bms-errmsg${errIsSuccess ? ' bms-errmsg-ok' : ''}`}
            data-testid="ERRMSG"
            role="status"
          >
            {errMsg ?? ''}
          </div>
        </div>

        <footer className="bms-fkey-bar">
          {fkeys
            .filter((k) => !k.hidden)
            .map((k) => (
              <button
                key={k.id}
                type={k.id === 'ENTER' ? 'submit' : 'button'}
                data-testid={k.id}
                disabled={k.disabled}
                onClick={k.id === 'ENTER' ? undefined : k.onClick}
                className={`bms-fkey-btn${k.variant === 'primary' ? ' primary' : k.variant === 'danger' ? ' danger' : ''}`}
              >
                {k.label}
              </button>
            ))}
          {user && (
            <span className="bms-user-badge">
              {user.userId} ({user.userType === 'A' ? 'Admin' : 'User'})
            </span>
          )}
        </footer>
      </form>
    </div>
  );
}
