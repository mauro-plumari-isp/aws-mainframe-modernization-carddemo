import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import { ApiClientError, BillPaymentInfo } from '../types/api';
import { validateBillPayment } from '../validation/validators';

export const BillPaymentPage: React.FC = () => {
  const [acctId, setAcctId] = useState('');
  const [billInfo, setBillInfo] = useState<BillPaymentInfo | null>(null);
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>('Enter Account ID and press ENTER');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleClear = () => {
    setAcctId('');
    setBillInfo(null);
    setConfirm('');
    setError(null);
    setInfo(null);
  };

  const handleContinue = async () => {
    setError(null);
    setInfo(null);

    if (!acctId.trim()) {
      setError('Acct ID can NOT be empty...');
      return;
    }

    // First step: lookup balance if not loaded for this acctId
    if (!billInfo || Number(billInfo.acctId) !== Number(acctId.trim())) {
      setConfirm('');
      setLoading(true);
      try {
        const res = await api.getBillPayment(acctId.trim());
        setBillInfo(res);
        if (res.currBal <= 0) {
          setError('You have nothing to pay...');
        } else {
          setInfo('Confirm to make a bill payment...');
        }
      } catch (err) {
        setBillInfo(null);
        setError(err instanceof ApiClientError ? err.message : 'Unable to lookup Account...');
      } finally {
        setLoading(false);
      }
      return;
    }

    // Second step: validate confirmation and submit payment
    const check = validateBillPayment(acctId, billInfo.currBal, confirm);
    if (!check.valid) {
      setError(check.message ?? 'Invalid input');
      return;
    }

    setLoading(true);
    try {
      const resp = await api.submitBillPayment({
        acctId: acctId.trim(),
        confirm: confirm.trim().toUpperCase(),
      });
      setBillInfo({ acctId: resp.acctId, currBal: resp.currBal });
      setConfirm('');
      setInfo(resp.message);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to Add Bill pay Transaction...');
    } finally {
      setLoading(false);
    }
  };

  return (
    <BmsScreen
      tranId="CB00"
      programName="COBIL00C"
      title="Bill Payment"
      errorMessage={error}
      infoMessage={info}
      pfKeys={[
        {
          key: 'ENTER',
          label: loading ? 'Processing...' : 'Continue',
          testId: 'pf-enter',
          onClick: handleContinue,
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
          key: 'F3',
          label: 'Back',
          testId: 'pf3',
          onClick: () => navigate('/menu'),
        },
      ]}
    >
      <div className="form-section">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="bill-acct">Enter Acct ID:</label>
            <input
              id="bill-acct"
              data-testid="bill-acctId"
              maxLength={11}
              value={acctId}
              onChange={(e) => {
                setAcctId(e.target.value);
                setConfirm('');
                setBillInfo(null);
              }}
              placeholder="00000000001"
              autoFocus
            />
          </div>
          <div className="field">
            <label>Your current balance is:</label>
            <div className="readonly-value" data-testid="bill-currBal">
              {billInfo ? `$${billInfo.currBal.toFixed(2)}` : '—'}
            </div>
          </div>
        </div>
      </div>

      {billInfo && (
        <div className="form-section">
          <div className="form-row-inline">
            <div className="field" style={{ maxWidth: 360 }}>
              <label htmlFor="bill-confirm">
                Do you want to pay your balance now. Please confirm (Y/N):
              </label>
              <input
                id="bill-confirm"
                data-testid="bill-confirm"
                maxLength={1}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value.toUpperCase())}
                placeholder="Y or N"
              />
            </div>
          </div>
        </div>
      )}
    </BmsScreen>
  );
};
