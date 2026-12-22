import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import { ApiClientError, PageResponse, TransactionDto } from '../types/api';

export const TransactionListPage: React.FC = () => {
  const [searchTranId, setSearchTranId] = useState('');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<PageResponse<TransactionDto>>({
    content: [],
    page: 0,
    size: 10,
    hasPrev: false,
    hasNext: false,
  });
  const [selections, setSelections] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>("Type 'S' to View Transaction details");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const loadTransactions = useCallback(async (targetPage: number, startId = searchTranId) => {
    setError(null);
    const trimmed = startId.trim();
    if (trimmed && !/^\d+$/.test(trimmed)) {
      setError('Tran ID must be Numeric ...');
      return;
    }
    setLoading(true);
    try {
      const res = await api.listTransactions({
        startTranId: trimmed || undefined,
        page: targetPage,
        size: 10,
      });
      setData(res);
      setPage(res.page);
      setSelections({});
      if (res.content.length === 0) {
        setInfo('No transactions found');
      } else {
        setInfo("Type 'S' to View Transaction details");
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to lookup transaction...');
    } finally {
      setLoading(false);
    }
  }, [searchTranId]);

  useEffect(() => {
    loadTransactions(0, '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleContinue = () => {
    const entries = Object.entries(selections).filter(([, v]) => v.trim() !== '');
    if (entries.length > 0) {
      const [tranId, action] = entries[0];
      if (action.trim().toUpperCase() === 'S') {
        navigate(`/transactions/view/${tranId}`);
        return;
      }
      setError('Invalid selection. Valid value is S');
      return;
    }
    loadTransactions(0, searchTranId);
  };

  const handlePrev = () => {
    if (!data.hasPrev) {
      setError('You are already at the top of the page...');
      return;
    }
    loadTransactions(page - 1, searchTranId);
  };

  const handleNext = () => {
    if (!data.hasNext) {
      setError('You are already at the bottom of the page...');
      return;
    }
    loadTransactions(page + 1, searchTranId);
  };

  return (
    <BmsScreen
      tranId="CT00"
      programName="COTRN00C"
      title="List Transactions"
      pageNumber={page + 1}
      errorMessage={error}
      infoMessage={info}
      pfKeys={[
        {
          key: 'ENTER',
          label: loading ? 'Loading...' : 'Continue',
          testId: 'pf-enter',
          onClick: handleContinue,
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
          label: 'Back',
          testId: 'pf3',
          onClick: () => navigate('/menu'),
        },
      ]}
    >
      <div className="form-section">
        <div className="form-row-inline">
          <div className="field" style={{ minWidth: 260 }}>
            <label htmlFor="tran-search-id">Search Tran ID:</label>
            <input
              id="tran-search-id"
              data-testid="transactions-search-tranId"
              maxLength={16}
              value={searchTranId}
              onChange={(e) => setSearchTranId(e.target.value)}
              placeholder="16-digit Transaction ID"
            />
          </div>
          <button
            type="button"
            className="pf-btn"
            onClick={() => navigate('/transactions/add')}
          >
            Add Transaction (CT02)
          </button>
        </div>
      </div>

      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Sel</th>
              <th>Transaction ID</th>
              <th>Date</th>
              <th>Description</th>
              <th style={{ textAlign: 'right' }}>Amount</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {data.content.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                  No transactions to display
                </td>
              </tr>
            ) : (
              data.content.map((t, i) => (
                <tr key={t.tranId} data-testid={`transaction-row-${i}`}>
                  <td>
                    <input
                      aria-label={`Select transaction ${t.tranId}`}
                      data-testid={`transaction-sel-${i}`}
                      className="sel-input"
                      maxLength={1}
                      value={selections[t.tranId] ?? ''}
                      onChange={(e) =>
                        setSelections((prev) => ({
                          ...prev,
                          [t.tranId]: e.target.value.toUpperCase(),
                        }))
                      }
                    />
                  </td>
                  <td>{t.tranId}</td>
                  <td>{t.origTs ? t.origTs.slice(0, 10) : '—'}</td>
                  <td>{t.description}</td>
                  <td
                    style={{ textAlign: 'right' }}
                    className={t.amount < 0 ? 'amount-neg' : 'amount-pos'}
                  >
                    {t.amount.toFixed(2)}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn-sm"
                      data-testid={`transaction-view-${i}`}
                      onClick={() => navigate(`/transactions/view/${t.tranId}`)}
                    >
                      View (S)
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
