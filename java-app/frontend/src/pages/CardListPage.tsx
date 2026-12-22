import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import { ApiClientError, CardSummary, PageResponse } from '../types/api';
import { validateAccountId, validateCardNumber } from '../validation/validators';

export const CardListPage: React.FC = () => {
  const [acctId, setAcctId] = useState('');
  const [cardNum, setCardNum] = useState('');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<PageResponse<CardSummary>>({
    content: [],
    page: 0,
    size: 7,
    hasPrev: false,
    hasNext: false,
  });
  const [selections, setSelections] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>("Type 'S' for View, 'U' for Update");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const loadCards = useCallback(
    async (targetPage: number, acctFilter = acctId, cardFilter = cardNum) => {
      setError(null);
      const acctCheck = validateAccountId(acctFilter, false);
      if (!acctCheck.valid) {
        setError(acctCheck.message ?? 'Invalid Account Number');
        return;
      }
      const cardCheck = validateCardNumber(cardFilter, false);
      if (!cardCheck.valid) {
        setError(cardCheck.message ?? 'Invalid Card Number');
        return;
      }
      setLoading(true);
      try {
        const res = await api.listCards({
          acctId: acctFilter.trim() || undefined,
          cardNum: cardFilter.trim() || undefined,
          page: targetPage,
          size: 7,
        });
        setData(res);
        setPage(res.page);
        setSelections({});
        if (res.content.length === 0) {
          setInfo('NO RECORDS TO SHOW');
        } else {
          setInfo("Type 'S' for View, 'U' for Update");
        }
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Unable to list cards');
      } finally {
        setLoading(false);
      }
    },
    [acctId, cardNum],
  );

  useEffect(() => {
    loadCards(0, '', '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleEnter = () => {
    const entries = Object.entries(selections).filter(([, v]) => v.trim() !== '');
    if (entries.length > 1) {
      setError('PLEASE SELECT ONLY ONE RECORD TO VIEW OR UPDATE');
      return;
    }
    if (entries.length === 1) {
      const [selectedCard, action] = entries[0];
      const upper = action.trim().toUpperCase();
      if (upper === 'S') {
        navigate(`/cards/view/${selectedCard}`);
        return;
      }
      if (upper === 'U') {
        navigate(`/cards/update/${selectedCard}`);
        return;
      }
      setError('Invalid selection. Valid values are S and U');
      return;
    }
    loadCards(0, acctId, cardNum);
  };

  const handlePrev = () => {
    if (!data.hasPrev) {
      setError('NO PREVIOUS PAGES TO DISPLAY');
      return;
    }
    loadCards(page - 1, acctId, cardNum);
  };

  const handleNext = () => {
    if (!data.hasNext) {
      setError('NO MORE PAGES TO DISPLAY');
      return;
    }
    loadCards(page + 1, acctId, cardNum);
  };

  return (
    <BmsScreen
      tranId="CCLI"
      programName="COCRDLIC"
      title="List Credit Cards"
      pageNumber={page + 1}
      errorMessage={error}
      infoMessage={info}
      pfKeys={[
        {
          key: 'ENTER',
          label: loading ? 'Loading...' : 'Search / Select',
          testId: 'pf-enter',
          onClick: handleEnter,
          disabled: loading,
          variant: 'primary',
        },
        {
          key: 'F7',
          label: 'Backward',
          testId: 'pf7',
          onClick: handlePrev,
          disabled: loading,
        },
        {
          key: 'F8',
          label: 'Forward',
          testId: 'pf8',
          onClick: handleNext,
          disabled: loading,
        },
        {
          key: 'F3',
          label: 'Exit',
          testId: 'pf3',
          onClick: () => navigate('/menu'),
        },
      ]}
    >
      <div className="form-section">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="card-filter-acct">Account Number :</label>
            <input
              id="card-filter-acct"
              data-testid="cards-filter-acctId"
              maxLength={11}
              value={acctId}
              onChange={(e) => setAcctId(e.target.value)}
              placeholder="11 digits (optional)"
            />
          </div>
          <div className="field">
            <label htmlFor="card-filter-num">Credit Card Number :</label>
            <input
              id="card-filter-num"
              data-testid="cards-filter-cardNum"
              maxLength={16}
              value={cardNum}
              onChange={(e) => setCardNum(e.target.value)}
              placeholder="16 digits (optional)"
            />
          </div>
        </div>
      </div>

      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Select</th>
              <th>Account Number</th>
              <th>Card Number</th>
              <th>Embossed Name</th>
              <th>Active</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {data.content.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                  No credit cards found
                </td>
              </tr>
            ) : (
              data.content.map((card, i) => (
                <tr key={card.cardNum} data-testid={`card-row-${i}`}>
                  <td>
                    <input
                      aria-label={`Select card ${card.cardNum}`}
                      data-testid={`card-sel-${i}`}
                      className="sel-input"
                      maxLength={1}
                      value={selections[card.cardNum] ?? ''}
                      onChange={(e) =>
                        setSelections((prev) => ({
                          ...prev,
                          [card.cardNum]: e.target.value.toUpperCase(),
                        }))
                      }
                    />
                  </td>
                  <td>{String(card.acctId).padStart(11, '0')}</td>
                  <td>{card.cardNum}</td>
                  <td>{card.embossedName}</td>
                  <td>
                    <span
                      className={`badge ${
                        card.activeStatus === 'Y' ? 'badge-active' : 'badge-inactive'
                      }`}
                    >
                      {card.activeStatus}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn-sm"
                      data-testid={`card-view-${i}`}
                      onClick={() => navigate(`/cards/view/${card.cardNum}`)}
                    >
                      View (S)
                    </button>
                    <button
                      type="button"
                      className="btn-sm"
                      data-testid={`card-update-${i}`}
                      onClick={() => navigate(`/cards/update/${card.cardNum}`)}
                    >
                      Update (U)
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </BmsScreen>
  );
};
