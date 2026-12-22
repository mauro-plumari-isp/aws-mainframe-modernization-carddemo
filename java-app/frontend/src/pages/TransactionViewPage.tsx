import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import { ApiClientError, TransactionDto } from '../types/api';

export const TransactionViewPage: React.FC = () => {
  const { tranId: routeTranId } = useParams<{ tranId?: string }>();
  const [tranId, setTranId] = useState(routeTranId ?? '');
  const [tran, setTran] = useState<TransactionDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>('Enter Tran ID and press ENTER to fetch');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const fetchTran = useCallback(async (id: string) => {
    setError(null);
    setInfo(null);
    if (!id.trim()) {
      setError('Tran ID can NOT be empty...');
      return;
    }
    setLoading(true);
    try {
      const resp = await api.getTransaction(id.trim());
      setTran(resp);
      setInfo('Transaction details loaded');
    } catch (err) {
      setTran(null);
      setError(err instanceof ApiClientError ? err.message : 'Transaction ID NOT found...');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (routeTranId) {
      setTranId(routeTranId);
      fetchTran(routeTranId);
    }
  }, [routeTranId, fetchTran]);

  const handleClear = () => {
    setTranId('');
    setTran(null);
    setError(null);
    setInfo(null);
  };

  return (
    <BmsScreen
      tranId="CT01"
      programName="COTRN01C"
      title="View Transaction"
      errorMessage={error}
      infoMessage={info}
      pfKeys={[
        {
          key: 'ENTER',
          label: loading ? 'Fetching...' : 'Fetch',
          testId: 'pf-enter',
          onClick: () => fetchTran(tranId),
          disabled: loading,
          variant: 'primary',
        },
        {
          key: 'F4',
          label: 'Clear',
          testId: 'pf4',
          onClick: handleClear,
        },
        {
          key: 'F5',
          label: 'Browse Tran.',
          testId: 'pf5',
          onClick: () => navigate('/transactions'),
        },
        {
          key: 'F3',
          label: 'Back',
          testId: 'pf3',
          onClick: () => navigate('/transactions'),
        },
      ]}
    >
      <div className="form-section">
        <div className="form-row-inline">
          <div className="field" style={{ minWidth: 260 }}>
            <label htmlFor="tran-view-id">Enter Tran ID:</label>
            <input
              id="tran-view-id"
              data-testid="transaction-tranId"
              maxLength={16}
              value={tranId}
              onChange={(e) => setTranId(e.target.value)}
              placeholder="0000000000000001"
              autoFocus
            />
          </div>
        </div>
      </div>

      {tran && (
        <div className="form-section">
          <h2 className="form-section-title">Transaction Details</h2>
          <div className="form-grid-3">
            <div className="field">
              <label>Transaction ID</label>
              <div className="readonly-value" data-testid="transaction-detail-tranId">
                {tran.tranId}
              </div>
            </div>
            <div className="field">
              <label>Card Number</label>
              <div className="readonly-value" data-testid="transaction-detail-cardNum">
                {tran.cardNum}
              </div>
            </div>
            <div className="field">
              <label>Type CD</label>
              <div className="readonly-value" data-testid="transaction-detail-typeCd">
                {tran.typeCd}
              </div>
            </div>
            <div className="field">
              <label>Category CD</label>
              <div className="readonly-value" data-testid="transaction-detail-catCd">
                {tran.catCd}
              </div>
            </div>
            <div className="field">
              <label>Source</label>
              <div className="readonly-value" data-testid="transaction-detail-source">
                {tran.source}
              </div>
            </div>
            <div className="field">
              <label>Amount</label>
              <div className="readonly-value" data-testid="transaction-detail-amount">
                {tran.amount.toFixed(2)}
              </div>
            </div>
            <div className="field" style={{ gridColumn: 'span 2' }}>
              <label>Description</label>
              <div className="readonly-value" data-testid="transaction-detail-description">
                {tran.description}
              </div>
            </div>
            <div className="field">
              <label>Orig Date</label>
              <div className="readonly-value" data-testid="transaction-detail-origTs">
                {tran.origTs}
              </div>
            </div>
            <div className="field">
              <label>Proc Date</label>
              <div className="readonly-value" data-testid="transaction-detail-procTs">
                {tran.procTs}
              </div>
            </div>
            <div className="field">
              <label>Merchant ID</label>
              <div className="readonly-value" data-testid="transaction-detail-merchantId">
                {tran.merchantId}
              </div>
            </div>
            <div className="field">
              <label>Merchant Name</label>
              <div className="readonly-value" data-testid="transaction-detail-merchantName">
                {tran.merchantName}
              </div>
            </div>
            <div className="field">
              <label>Merchant City</label>
              <div className="readonly-value" data-testid="transaction-detail-merchantCity">
                {tran.merchantCity}
              </div>
            </div>
            <div className="field">
              <label>Merchant Zip</label>
              <div className="readonly-value" data-testid="transaction-detail-merchantZip">
                {tran.merchantZip}
              </div>
            </div>
          </div>
        </div>
      )}
    </BmsScreen>
  );
};
