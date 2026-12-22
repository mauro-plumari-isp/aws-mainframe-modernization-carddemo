import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import type { Card } from '../types';
import { padAcctId, validateCardListFilters } from '../validation/validators';

export function CardListScreen() {
  const navigate = useNavigate();
  const [acctFilter, setAcctFilter] = useState('');
  const [cardFilter, setCardFilter] = useState('');
  const [appliedAcct, setAppliedAcct] = useState('');
  const [appliedCard, setAppliedCard] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<Card[]>([]);
  const [hasPrev, setHasPrev] = useState(false);
  const [hasNext, setHasNext] = useState(false);
  const [sels, setSels] = useState<Record<number, string>>({});
  const [infoMsg, setInfoMsg] = useState('TYPE S FOR DETAIL, U TO UPDATE ANY RECORD');
  const [errMsg, setErrMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const loadPage = useCallback(async (targetPage: number, acct: string, card: string) => {
    setBusy(true);
    setErrMsg('');
    try {
      const res = await api.listCards({
        acctId: acct || undefined,
        cardNum: card || undefined,
        page: targetPage,
      });
      setItems(res.items);
      setPage(res.page);
      setHasPrev(res.hasPrev);
      setHasNext(res.hasNext);
      setSels({});
      if (res.items.length === 0) {
        setErrMsg('NO RECORDS FOUND FOR THIS SEARCH CONDITION.');
      } else {
        setInfoMsg('TYPE S FOR DETAIL, U TO UPDATE ANY RECORD');
      }
    } catch (err) {
      setErrMsg(err instanceof ApiError ? err.message : 'Error reading Card Data File');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void loadPage(1, '', '');
  }, [loadPage]);

  const handleEnter = () => {
    const selectedEntries = Object.entries(sels).filter(([, v]) => v.trim() !== '');
    if (selectedEntries.length > 0) {
      if (selectedEntries.length > 1) {
        setErrMsg('PLEASE SELECT ONLY ONE RECORD TO VIEW OR UPDATE');
        return;
      }
      const [idxStr, rawCode] = selectedEntries[0];
      const code = rawCode.trim().toUpperCase();
      const card = items[Number(idxStr)];
      if (!card) {
        setErrMsg('INVALID ACTION CODE');
        return;
      }
      const q = `acctId=${encodeURIComponent(padAcctId(card.acctId))}&cardNum=${encodeURIComponent(card.cardNum)}`;
      if (code === 'S') {
        navigate(`/cards/view?${q}`);
        return;
      }
      if (code === 'U') {
        navigate(`/cards/update?${q}`);
        return;
      }
      setErrMsg('INVALID ACTION CODE');
      return;
    }

    const vErr = validateCardListFilters(acctFilter, cardFilter);
    if (vErr) {
      setErrMsg(vErr.error);
      return;
    }
    const nextAcct = acctFilter.trim();
    const nextCard = cardFilter.trim();
    setAppliedAcct(nextAcct);
    setAppliedCard(nextCard);
    void loadPage(1, nextAcct, nextCard);
  };

  const handlePrev = () => {
    if (!hasPrev || page <= 1) {
      setInfoMsg('');
      setErrMsg('NO PREVIOUS PAGES TO DISPLAY');
      return;
    }
    void loadPage(page - 1, appliedAcct, appliedCard);
  };

  const handleNext = () => {
    if (!hasNext) {
      setInfoMsg('');
      setErrMsg('NO MORE PAGES TO DISPLAY');
      return;
    }
    void loadPage(page + 1, appliedAcct, appliedCard);
  };

  const rows = Array.from({ length: 7 }, (_, i) => items[i] ?? null);

  return (
    <BmsScreen
      trnName="CCLI"
      pgmName="COCRDLIC"
      heading="List Credit Cards"
      pageNumber={page}
      pageTestId="PAGENO"
      infoMsg={infoMsg}
      showInfoMsg
      errMsg={errMsg}
      onSubmit={handleEnter}
      fkeys={[
        { id: 'ENTER', label: 'ENTER=Process', onClick: handleEnter, variant: 'primary', disabled: busy },
        { id: 'PF3', label: 'F3=Exit', onClick: () => navigate('/menu') },
        { id: 'PF7', label: 'F7=Backward', onClick: handlePrev, disabled: busy },
        { id: 'PF8', label: 'F8=Forward', onClick: handleNext, disabled: busy },
      ]}
    >
      <div className="bms-grid-2">
        <div className="bms-field">
          <label className="bms-label" htmlFor="crdli-acct">
            Account Number :
          </label>
          <input
            id="crdli-acct"
            data-testid="ACCTSID"
            className="bms-input"
            maxLength={11}
            autoFocus
            value={acctFilter}
            onChange={(e) => setAcctFilter(e.target.value)}
            style={{ width: 150 }}
          />
        </div>
        <div className="bms-field">
          <label className="bms-label" htmlFor="crdli-card">
            Credit Card Number :
          </label>
          <input
            id="crdli-card"
            data-testid="CARDSID"
            className="bms-input"
            maxLength={16}
            value={cardFilter}
            onChange={(e) => setCardFilter(e.target.value)}
            style={{ width: 190 }}
          />
        </div>
      </div>

      <table className="bms-table">
        <thead>
          <tr>
            <th style={{ width: 64 }}>Select</th>
            <th>Account Number</th>
            <th>Card Number</th>
            <th style={{ width: 90 }}>Active</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((card, i) => {
            const n = i + 1;
            return (
              <tr key={n}>
                <td>
                  <input
                    data-testid={`CRDSEL${n}`}
                    className="bms-input bms-sel-input"
                    maxLength={1}
                    disabled={!card}
                    value={sels[i] ?? ''}
                    onChange={(e) => setSels((prev) => ({ ...prev, [i]: e.target.value }))}
                  />
                </td>
                <td data-testid={`ACCTNO${n}`}>{card ? padAcctId(card.acctId) : ''}</td>
                <td data-testid={`CRDNUM${n}`}>{card ? card.cardNum : ''}</td>
                <td data-testid={`CRDSTS${n}`}>{card ? card.activeStatus : ''}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </BmsScreen>
  );
}
