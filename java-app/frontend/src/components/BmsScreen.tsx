import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { isMockMode } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { PfKeyHandlers, usePfKeys } from '../hooks/usePfKeys';

export interface PfKeyButtonSpec {
  key: 'ENTER' | 'F3' | 'F4' | 'F5' | 'F7' | 'F8' | 'F12';
  label: string;
  testId: string;
  onClick?: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'danger';
}

interface BmsScreenProps {
  tranId: string;
  programName: string;
  title: string;
  pageNumber?: number;
  showSysInfo?: boolean;
  errorMessage?: string | null;
  infoMessage?: string | null;
  pfKeys: PfKeyButtonSpec[];
  children: React.ReactNode;
}

function formatBmsDate(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const yy = String(d.getFullYear()).slice(-2);
  return `${mm}/${dd}/${yy}`;
}

function formatBmsTime(d: Date): string {
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export const BmsScreen: React.FC<BmsScreenProps> = ({
  tranId,
  programName,
  title,
  pageNumber,
  showSysInfo = false,
  errorMessage,
  infoMessage,
  pfKeys,
  children,
}) => {
  const [now, setNow] = useState(() => new Date());
  const { user, isAuthenticated, isAdmin, signOut } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const handlers: PfKeyHandlers = {};
  for (const btn of pfKeys) {
    if (btn.disabled || !btn.onClick) continue;
    if (btn.key === 'ENTER') handlers.onEnter = btn.onClick;
    if (btn.key === 'F3') handlers.onF3 = btn.onClick;
    if (btn.key === 'F4') handlers.onF4 = btn.onClick;
    if (btn.key === 'F5') handlers.onF5 = btn.onClick;
    if (btn.key === 'F7') handlers.onF7 = btn.onClick;
    if (btn.key === 'F8') handlers.onF8 = btn.onClick;
    if (btn.key === 'F12') handlers.onF12 = btn.onClick;
  }
  usePfKeys(handlers);

  const handleSignOut = () => {
    signOut();
    navigate('/signon');
  };

  return (
    <div className="bms-page">
      <header className="bms-header" data-testid="bms-header">
        <div className="bms-header-col bms-header-left">
          <div>
            <span className="bms-meta-label">Tran:</span>{' '}
            <span className="bms-meta-value" data-testid="header-tranid">
              {tranId}
            </span>
          </div>
          <div>
            <span className="bms-meta-label">Prog:</span>{' '}
            <span className="bms-meta-value" data-testid="header-program">
              {programName}
            </span>
          </div>
          {showSysInfo && (
            <div>
              <span className="bms-meta-label">AppID:</span>{' '}
              <span className="bms-meta-value">CARDDEMO</span>
            </div>
          )}
        </div>

        <div className="bms-header-col bms-header-center">
          <div className="bms-app-title">AWS Mainframe Modernization</div>
          <div className="bms-app-subtitle">
            CardDemo {isMockMode() && <span className="mock-badge">MOCK</span>}
          </div>
        </div>

        <div className="bms-header-col bms-header-right">
          <div>
            <span className="bms-meta-label">Date:</span>{' '}
            <span className="bms-meta-value" data-testid="header-date">
              {formatBmsDate(now)}
            </span>
          </div>
          <div>
            <span className="bms-meta-label">Time:</span>{' '}
            <span className="bms-meta-value" data-testid="header-time">
              {formatBmsTime(now)}
            </span>
          </div>
          {showSysInfo && (
            <div>
              <span className="bms-meta-label">SysID:</span>{' '}
              <span className="bms-meta-value">CICS01</span>
            </div>
          )}
        </div>
      </header>

      {isAuthenticated && user && (
        <nav className="bms-subnav">
          <div className="bms-subnav-links">
            <Link to={isAdmin ? '/admin' : '/menu'} className="subnav-link">
              {isAdmin ? 'Admin Menu' : 'Main Menu'}
            </Link>
            {isAdmin && (
              <>
                <Link to="/menu" className="subnav-link">
                  User Menu
                </Link>
                <Link to="/admin/batch" className="subnav-link">
                  Batch Jobs
                </Link>
              </>
            )}
          </div>
          <div className="bms-subnav-user">
            <span className="user-pill" data-testid="header-user">
              {user.userId} ({user.userType === 'A' ? 'Admin' : 'User'})
            </span>
            <button
              type="button"
              className="btn-link"
              onClick={handleSignOut}
              data-testid="header-signout"
            >
              Sign Out
            </button>
          </div>
        </nav>
      )}

      <main className="bms-main">
        <div className="bms-title-bar">
          <h1 className="bms-screen-title" data-testid="screen-title">
            {title}
          </h1>
          {pageNumber !== undefined && (
            <span className="bms-page-indicator" data-testid="page-indicator">
              Page: {pageNumber}
            </span>
          )}
        </div>

        <div className="bms-body">{children}</div>

        <div className="bms-messages">
          {errorMessage && (
            <div className="msg msg-error" role="alert" data-testid="message-error">
              {errorMessage}
            </div>
          )}
          {infoMessage && (
            <div className="msg msg-info" role="status" data-testid="message-info">
              {infoMessage}
            </div>
          )}
        </div>
      </main>

      <footer className="bms-footer" data-testid="bms-footer">
        <div className="pf-key-bar">
          {pfKeys.map((btn) => (
            <button
              key={btn.testId}
              type="button"
              data-testid={btn.testId}
              disabled={btn.disabled}
              onClick={btn.onClick}
              className={`pf-btn pf-btn-${btn.variant ?? 'secondary'}`}
            >
              <span className="pf-kbd">{btn.key}</span>
              <span>{btn.label}</span>
            </button>
          ))}
        </div>
      </footer>
    </div>
  );
};
