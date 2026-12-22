import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import type { UserRecord } from '../types';

export function UserListScreen() {
  const navigate = useNavigate();
  const [usrIdIn, setUsrIdIn] = useState('');
  const [appliedStart, setAppliedStart] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<UserRecord[]>([]);
  const [hasPrev, setHasPrev] = useState(false);
  const [hasNext, setHasNext] = useState(false);
  const [sels, setSels] = useState<Record<number, string>>({});
  const [errMsg, setErrMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const loadPage = useCallback(async (targetPage: number, startUserId: string) => {
    setBusy(true);
    setErrMsg('');
    try {
      const res = await api.listUsers({
        startUserId: startUserId || undefined,
        page: targetPage,
      });
      setItems(res.items);
      setPage(res.page);
      setHasPrev(res.hasPrev);
      setHasNext(res.hasNext);
      setSels({});
    } catch (err) {
      setErrMsg(err instanceof ApiError ? err.message : 'Unable to lookup User...');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void loadPage(1, '');
  }, [loadPage]);

  const handleEnter = () => {
    const selectedEntries = Object.entries(sels).filter(([, v]) => v.trim() !== '');
    if (selectedEntries.length > 0) {
      const [idxStr, rawCode] = selectedEntries[0];
      const code = rawCode.trim().toUpperCase();
      const usr = items[Number(idxStr)];
      if (usr && code === 'U') {
        navigate(`/users/update?userId=${encodeURIComponent(usr.userId)}`);
        return;
      }
      if (usr && code === 'D') {
        navigate(`/users/delete?userId=${encodeURIComponent(usr.userId)}`);
        return;
      }
      setErrMsg('Invalid selection. Valid values are U and D');
      return;
    }

    const nextStart = usrIdIn.trim().toUpperCase();
    setAppliedStart(nextStart);
    void loadPage(1, nextStart);
  };

  const handlePrev = () => {
    if (!hasPrev || page <= 1) {
      setErrMsg('You are already at the top of the page...');
      return;
    }
    void loadPage(page - 1, appliedStart);
  };

  const handleNext = () => {
    if (!hasNext) {
      setErrMsg('You are already at the bottom of the page...');
      return;
    }
    void loadPage(page + 1, appliedStart);
  };

  const rows = Array.from({ length: 10 }, (_, i) => items[i] ?? null);

  return (
    <BmsScreen
      trnName="CU00"
      pgmName="COUSR00C"
      heading="List Users"
      pageNumber={page}
      pageTestId="PAGENUM"
      errMsg={errMsg}
      onSubmit={handleEnter}
      fkeys={[
        { id: 'ENTER', label: 'ENTER=Continue', onClick: handleEnter, variant: 'primary', disabled: busy },
        { id: 'PF3', label: 'F3=Back', onClick: () => navigate('/admin') },
        { id: 'PF7', label: 'F7=Backward', onClick: handlePrev, disabled: busy },
        { id: 'PF8', label: 'F8=Forward', onClick: handleNext, disabled: busy },
      ]}
    >
      <div className="bms-field">
        <label className="bms-label" htmlFor="usr00-search">
          Search User ID :
        </label>
        <input
          id="usr00-search"
          data-testid="USRIDIN"
          className="bms-input"
          maxLength={8}
          autoFocus
          value={usrIdIn}
          onChange={(e) => setUsrIdIn(e.target.value)}
          style={{ width: 150 }}
        />
      </div>

      <table className="bms-table">
        <thead>
          <tr>
            <th style={{ width: 52 }}>Sel</th>
            <th style={{ width: 110 }}>User ID</th>
            <th>First Name</th>
            <th>Last Name</th>
            <th style={{ width: 70 }}>Type</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((u, i) => {
            const n2 = String(i + 1).padStart(2, '0');
            const n4 = String(i + 1).padStart(4, '0');
            return (
              <tr key={n2}>
                <td>
                  <input
                    data-testid={`SEL${n4}`}
                    className="bms-input bms-sel-input"
                    maxLength={1}
                    disabled={!u}
                    value={sels[i] ?? ''}
                    onChange={(e) => setSels((prev) => ({ ...prev, [i]: e.target.value }))}
                  />
                </td>
                <td data-testid={`USRID${n2}`}>{u ? u.userId : ''}</td>
                <td data-testid={`FNAME${n2}`}>{u ? u.firstName : ''}</td>
                <td data-testid={`LNAME${n2}`}>{u ? u.lastName : ''}</td>
                <td data-testid={`UTYPE${n2}`}>{u ? u.userType : ''}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </BmsScreen>
  );
}
