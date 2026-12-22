import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import { ApiClientError, CardDetail } from '../types/api';
import { validateAccountId, validateCardNumber } from '../validation/validators';

export const CardViewPage: React.FC = () => {
  const { cardNum: routeCardNum } = useParams<{ cardNum?: string }>();
  const [acctId, setAcctId] = useState('');
  const [cardNum, setCardNum] = useState(routeCardNum ?? '');
  const [card, setCard] = useState<CardDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>('Enter Card Number to view details');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const searchCard = useCallback(async (cNum: string, aId: string) => {
    setError(null);
    setInfo(null);
    const aCheck = validateAccountId(aId, false);
    if (!aCheck.valid) {
      setError(aCheck.message ?? 'Invalid Account Number');
      return;
    }
    const cCheck = validateCardNumber(cNum, true);
    if (!cCheck.valid) {
      setError(cCheck.message ?? 'Invalid Card Number');
      return;
    }
    setLoading(true);
    try {
      const resp = await api.getCard(cNum.trim(), aId.trim() || undefined);
      setCard(resp);
      setAcctId(String(resp.acctId).padStart(11, '0'));
      setInfo('Displaying details of given Card');
    } catch (err) {
      setCard(null);
      setError(err instanceof ApiClientError ? err.message : 'Unable to fetch card');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (routeCardNum) {
      setCardNum(routeCardNum);
      searchCard(routeCardNum, '');
    }
  }, [routeCardNum, searchCard]);

  const expiryDisplay = card?.expirationDate
    ? `${card.expirationDate.slice(5, 7)} / ${card.expirationDate.slice(0, 4)}`
    : '—';

  return (
    <BmsScreen
      tranId="CCDL"
      programName="COCRDSLC"
      title="View Credit Card Detail"
      errorMessage={error}
      infoMessage={info}
      pfKeys={[
        {
          key: 'ENTER',
          label: loading ? 'Searching...' : 'Search Cards',
          testId: 'pf-enter',
          onClick: () => searchCard(cardNum, acctId),
          disabled: loading,
          variant: 'primary',
        },
        {
          key: 'F3',
          label: 'Exit',
          testId: 'pf3',
          onClick: () => navigate('/cards'),
        },
      ]}
    >
      <div className="form-section">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="card-view-acct">Account Number :</label>
            <input
              id="card-view-acct"
              data-testid="card-acctId"
              maxLength={11}
              value={acctId}
              onChange={(e) => setAcctId(e.target.value)}
              placeholder="11 digits (optional)"
            />
          </div>
          <div className="field">
            <label htmlFor="card-view-num">Card Number :</label>
            <input
              id="card-view-num"
              data-testid="card-cardNum"
              maxLength={16}
              value={cardNum}
              onChange={(e) => setCardNum(e.target.value)}
              placeholder="16 digits"
              autoFocus
            />
          </div>
        </div>
      </div>

      {card && (
        <div className="form-section">
          <h2 className="form-section-title">Card Details</h2>
          <div className="form-grid">
            <div className="field">
              <label>Account Number</label>
              <div className="readonly-value" data-testid="card-detail-acctId">
                {card.acctId}
              </div>
            </div>
            <div className="field">
              <label>Card Number</label>
              <div className="readonly-value" data-testid="card-detail-cardNum">
                {card.cardNum}
              </div>
            </div>
            <div className="field">
              <label>Name on card</label>
              <div className="readonly-value" data-testid="card-detail-embossedName">
                {card.embossedName}
              </div>
            </div>
            <div className="field">
              <label>Card Active Y/N</label>
              <div className="readonly-value" data-testid="card-detail-activeStatus">
                {card.activeStatus}
              </div>
            </div>
            <div className="field">
              <label>Expiry Date (MM / YYYY)</label>
              <div className="readonly-value" data-testid="card-detail-expiry">
                {expiryDisplay}
              </div>
            </div>
            {card.cvvCd && (
              <div className="field">
                <label>CVV Code</label>
                <div className="readonly-value" data-testid="card-detail-cvv">
                  {card.cvvCd}
                </div>
              </div>
            )}
          </div>
          <div style={{ marginTop: 12 }}>
            <button
              type="button"
              className="pf-btn"
              onClick={() => navigate(`/cards/update/${card.cardNum}`)}
            >
              Update Card (CCUP)
            </button>
          </div>
        </div>
      )}
    </BmsScreen>
  );
};
