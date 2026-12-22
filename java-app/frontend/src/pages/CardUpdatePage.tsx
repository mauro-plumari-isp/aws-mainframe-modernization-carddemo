import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import { ApiClientError, CardDetail } from '../types/api';
import {
  validateAccountId,
  validateCardNumber,
  validateCardUpdate,
} from '../validation/validators';

export const CardUpdatePage: React.FC = () => {
  const { cardNum: routeCardNum } = useParams<{ cardNum?: string }>();
  const [acctId, setAcctId] = useState('');
  const [cardNum, setCardNum] = useState(routeCardNum ?? '');
  const [loaded, setLoaded] = useState<CardDetail | null>(null);
  const [embossedName, setEmbossedName] = useState('');
  const [activeStatus, setActiveStatus] = useState('Y');
  const [expiryMonth, setExpiryMonth] = useState('');
  const [expiryYear, setExpiryYear] = useState('');
  const [validated, setValidated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>('Enter Card Number to fetch and update');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const populate = (c: CardDetail) => {
    setLoaded(c);
    setAcctId(String(c.acctId).padStart(11, '0'));
    setCardNum(c.cardNum);
    setEmbossedName(c.embossedName);
    setActiveStatus(c.activeStatus);
    setExpiryYear(c.expirationDate.slice(0, 4));
    setExpiryMonth(c.expirationDate.slice(5, 7));
    setValidated(false);
  };

  const fetchCard = useCallback(async (cNum: string, aId: string) => {
    setError(null);
    setErrorField(null);
    setInfo(null);
    const aCheck = validateAccountId(aId, false);
    if (!aCheck.valid) {
      setError(aCheck.message ?? 'Invalid Account Number');
      setErrorField('acctId');
      return;
    }
    const cCheck = validateCardNumber(cNum, true);
    if (!cCheck.valid) {
      setError(cCheck.message ?? 'Invalid Card Number');
      setErrorField('cardNum');
      return;
    }
    setLoading(true);
    try {
      const resp = await api.getCard(cNum.trim(), aId.trim() || undefined);
      populate(resp);
      setInfo('Modify card details and press ENTER to validate, then F5 to save');
    } catch (err) {
      setLoaded(null);
      setError(err instanceof ApiClientError ? err.message : 'Unable to fetch card');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (routeCardNum) {
      fetchCard(routeCardNum, '');
    }
  }, [routeCardNum, fetchCard]);

  const handleProcess = () => {
    if (!loaded) {
      fetchCard(cardNum, acctId);
      return;
    }
    setError(null);
    setErrorField(null);
    const check = validateCardUpdate({
      embossedName,
      activeStatus,
      expiryMonth,
      expiryYear,
    });
    if (!check.valid) {
      setValidated(false);
      setError(check.message ?? 'Invalid card details');
      setErrorField(check.field ?? null);
      return;
    }
    setValidated(true);
    setInfo('Changes validated. Press F5 to save.');
  };

  const handleSave = async () => {
    if (!loaded) return;
    setError(null);
    setErrorField(null);
    const check = validateCardUpdate({
      embossedName,
      activeStatus,
      expiryMonth,
      expiryYear,
    });
    if (!check.valid) {
      setError(check.message ?? 'Invalid card details');
      setErrorField(check.field ?? null);
      return;
    }
    setLoading(true);
    try {
      const updated = await api.updateCard(loaded.cardNum, {
        acctId: String(loaded.acctId).padStart(11, '0'),
        embossedName: embossedName.trim(),
        activeStatus: activeStatus.trim().toUpperCase(),
        expiryMonth: expiryMonth.trim().padStart(2, '0'),
        expiryYear: expiryYear.trim(),
      });
      populate(updated);
      setInfo(updated.message ?? 'Changes committed to database');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
        setErrorField(err.field);
      } else {
        setError('Unable to update card');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    setError(null);
    setErrorField(null);
    if (loaded) {
      populate(loaded);
      setInfo('Changes cancelled');
    } else {
      setAcctId('');
      setCardNum('');
    }
  };

  const fieldCls = (name: string) => `field ${errorField === name ? 'field-error' : ''}`;

  return (
    <BmsScreen
      tranId="CCUP"
      programName="COCRDUPC"
      title="Update Credit Card Details"
      errorMessage={error}
      infoMessage={info}
      pfKeys={[
        {
          key: 'ENTER',
          label: loaded ? 'Process' : 'Fetch',
          testId: 'pf-enter',
          onClick: handleProcess,
          disabled: loading,
          variant: 'primary',
        },
        {
          key: 'F5',
          label: 'Save',
          testId: 'pf5',
          onClick: handleSave,
          disabled: loading || !loaded,
          variant: validated ? 'primary' : 'secondary',
        },
        {
          key: 'F12',
          label: 'Cancel',
          testId: 'pf12',
          onClick: handleCancel,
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
        <div className="form-row-inline">
          <div className={fieldCls('acctId')} style={{ minWidth: 200 }}>
            <label htmlFor="card-upd-acct">Account Number :</label>
            <input
              id="card-upd-acct"
              data-testid="card-acctId"
              maxLength={11}
              value={acctId}
              onChange={(e) => {
                setAcctId(e.target.value);
                setLoaded(null);
                setValidated(false);
              }}
            />
          </div>
          <div className={fieldCls('cardNum')} style={{ minWidth: 240 }}>
            <label htmlFor="card-upd-num">Card Number :</label>
            <input
              id="card-upd-num"
              data-testid="card-cardNum"
              maxLength={16}
              value={cardNum}
              onChange={(e) => {
                setCardNum(e.target.value);
                setLoaded(null);
                setValidated(false);
              }}
              autoFocus
            />
          </div>
          <button
            type="button"
            className="pf-btn"
            data-testid="card-fetch"
            onClick={() => fetchCard(cardNum, acctId)}
            disabled={loading}
          >
            Fetch Card
          </button>
        </div>
      </div>

      {loaded && (
        <div className="form-section">
          <h2 className="form-section-title">Editable Card Fields</h2>
          <div className="form-grid">
            <div className={fieldCls('embossedName')}>
              <label htmlFor="card-upd-name">Name on card :</label>
              <input
                id="card-upd-name"
                data-testid="card-embossedName"
                maxLength={50}
                value={embossedName}
                onChange={(e) => {
                  setValidated(false);
                  setEmbossedName(e.target.value);
                }}
              />
            </div>
            <div className={fieldCls('activeStatus')}>
              <label htmlFor="card-upd-active">Card Active Y/N :</label>
              <input
                id="card-upd-active"
                data-testid="card-activeStatus"
                maxLength={1}
                value={activeStatus}
                onChange={(e) => {
                  setValidated(false);
                  setActiveStatus(e.target.value.toUpperCase());
                }}
              />
            </div>
            <div className={fieldCls('expiryMonth')}>
              <label htmlFor="card-upd-month">Expiry Month (01-12) :</label>
              <input
                id="card-upd-month"
                data-testid="card-expiryMonth"
                maxLength={2}
                value={expiryMonth}
                onChange={(e) => {
                  setValidated(false);
                  setExpiryMonth(e.target.value);
                }}
              />
            </div>
            <div className={fieldCls('expiryYear')}>
              <label htmlFor="card-upd-year">Expiry Year (YYYY) :</label>
              <input
                id="card-upd-year"
                data-testid="card-expiryYear"
                maxLength={4}
                value={expiryYear}
                onChange={(e) => {
                  setValidated(false);
                  setExpiryYear(e.target.value);
                }}
              />
            </div>
          </div>
        </div>
      )}
    </BmsScreen>
  );
};
