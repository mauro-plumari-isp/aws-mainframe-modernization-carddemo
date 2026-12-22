import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import type { Transaction } from '../types';
import { formatMoneyDisplay, validateTranListFilter } from '../validation/validators';

function formatTranDate(ts: string): string {
  // COBOL origTs is YYYY-MM-DD-HH.MM.SS.ffffff -> display MM/DD/YY (8 chars)
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ts);
  if (!m) return ts.slice(0, 8);
  return `${m[2]}/${m[3]}/${m[1].slice(-2)}`;
}

export function TransactionListScreen() {
  const navigate = useNavigate();
  const [tranIdIn, setTranIdIn] = useState('');
  const [appliedStart, setAppliedStart] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<Transaction[]>([]);
  const [hasPrev, setHasPrev] = useState(false);
  const [hasNext, setHasNext] = useState(false);
  const [sels, setSels] = useState<Record<number, string>>({});
  const [errMsg, setErrMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const loadPage = useCallback(async (targetPage: number, startTranId: string) => {
    setBusy(true);
    setErrMsg('');
    try {
      const res = await api.listTransactions({
        startTranId: startTranId || undefined,
        page: targetPage,
      });
      setItems(res.items);
      setPage(res.page);
      setHasPrev(res.hasPrev);
      setHasNext(res.hasNext);
      setSels({});
    } catch (err) {
      setErrMsg(err instanceof ApiError ? err.message : 'Unable to lookup transaction...');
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
      const tx = items[Number(idxStr)];
      if (code === 'S' && tx) {
        navigate(`/transactions/view?tranId=${encodeURIComponent(tx.tranId)}`);
        return;
      }
      setErrMsg('Invalid selection. Valid value is S');
      return;
    }

    const vErr = validateTranListFilter(tranIdIn);
    if (vErr) {
      setErrMsg(vErr.error);
      return;
    }
    const nextStart = tranIdIn.trim();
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
      trnName="CT00"
      pgmName="COTRN00C"
      heading="List Transactions"
      pageNumber={page}
      pageTestId="PAGENUM"
      errMsg={errMsg}
      onSubmit={handleEnter}
      fkeys={[
        { id: 'ENTER', label: 'ENTER=Continue', onClick: handleEnter, variant: 'primary', disabled: busy },
        { id: 'PF3', label: 'F3=Back', onClick: () => navigate('/menu') },
        { id: 'PF7', label: 'F7=Backward', onClick: handlePrev, disabled: busy },
        { id: 'PF8', label: 'F8=Forward', onClick: handleNext, disabled: busy },
      ]}
    >
      <div className="bms-field">
        <label className="bms-label" htmlFor="trn00-search">
          Search Tran ID :
        </label>
        <input
          id="trn00-search"
          data-testid="TRNIDIN"
          className="bms-input"
          maxLength={16}
          autoFocus
          value={tranIdIn}
          onChange={(e) => setTranIdIn(e.target.value)}
          style={{ width: 200 }}
        />
      </div>

      <table className="bms-table">
        <thead>
          <tr>
            <th style={{ width: 52 }}>Sel</th>
            <th>Transaction ID</th>
            <th style={{ width: 96 }}>Date</th>
            <th>Description</th>
            <th style={{ width: 120, textAlign: 'right' }}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((tx, i) => {
            const n2 = String(i + 1).padStart(2, '0');
            const n3 = String(i + 1).padStart(3, '0');
            const n4 = String(i + 1).padStart(4, '0');
            return (
              <tr key={n2}>
                <td>
                  <input
                    data-testid={`SEL${n4}`}
                    className="bms-input bms-sel-input"
                    maxLength={1}
                    disabled={!tx}
                    value={sels[i] ?? ''}
                    onChange={(e) => setSels((prev) => ({ ...prev, [i]: e.target.value }))}
                  />
                </td>
                <td data-testid={`TRNID${n2}`}>{tx ? tx.tranId : ''}</td>
                <td data-testid={`TDATE${n2}`}>{tx ? formatTranDate(tx.origTs) : ''}</td>
                <td data-testid={`TDESC${n2}`}>{tx ? tx.desc : ''}</td>
                <td data-testid={`TAMT${n3}`} style={{ textAlign: 'right' }}>
                  {tx ? formatMoneyDisplay(tx.amt) : ''}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </BmsScreen>
  );
}
