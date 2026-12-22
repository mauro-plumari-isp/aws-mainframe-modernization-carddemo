import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import {
  formatMoneyDisplay,
  padAcctId,
  validateBillPaymentConfirm,
  validateBillPaymentLookup,
} from '../validation/validators';

export function BillPaymentScreen() {
  const navigate = useNavigate();
  const [acctIdInput, setAcctIdInput] = useState('');
  const [loadedAcctId, setLoadedAcctId] = useState<string | null>(null);
  const [currBal, setCurrBal] = useState<string>('');
  const [confirm, setConfirm] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleContinue = async () => {
    const vAcct = validateBillPaymentLookup(acctIdInput);
    if (vAcct) {
      setIsSuccess(false);
      setErrMsg(vAcct.error);
      return;
    }

    const padded = padAcctId(acctIdInput.trim());

    if (loadedAcctId !== padded) {
      setBusy(true);
      setErrMsg('');
      setIsSuccess(false);
      setConfirm('');
      try {
        const res = await api.getBillPayment(padded);
        setLoadedAcctId(padded);
        setCurrBal(formatMoneyDisplay(res.currBal));
        if (Number(res.currBal) <= 0) {
          setErrMsg('You have nothing to pay...');
        } else {
          setErrMsg('Confirm to make a bill payment...');
        }
      } catch (err) {
        setLoadedAcctId(null);
        setCurrBal('');
        setErrMsg(err instanceof ApiError ? err.message : 'Unable to lookup Account...');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!confirm.trim()) {
      setIsSuccess(false);
      setErrMsg(Number(currBal) <= 0 ? 'You have nothing to pay...' : 'Confirm to make a bill payment...');
      return;
    }

    const vConf = validateBillPaymentConfirm(confirm);
    if (vConf) {
      setIsSuccess(false);
      setErrMsg(vConf.error);
      return;
    }

    setBusy(true);
    setErrMsg('');
    setIsSuccess(false);
    try {
      const res = await api.submitBillPayment(padded, confirm.trim().toUpperCase());
      setCurrBal(formatMoneyDisplay(res.account.currBal));
      setConfirm('');
      setIsSuccess(true);
      setErrMsg(res.message);
    } catch (err) {
      setConfirm('');
      setIsSuccess(false);
      setErrMsg(err instanceof ApiError ? err.message : 'Unable to Update Account...');
    } finally {
      setBusy(false);
    }
  };

  const handleClear = () => {
    setAcctIdInput('');
    setLoadedAcctId(null);
    setCurrBal('');
    setConfirm('');
    setErrMsg('');
    setIsSuccess(false);
  };

  return (
    <BmsScreen
      trnName="CB00"
      pgmName="COBIL00C"
      heading="Bill Payment"
      errMsg={errMsg}
      errIsSuccess={isSuccess}
      onSubmit={() => void handleContinue()}
      fkeys={[
        { id: 'ENTER', label: 'ENTER=Continue', onClick: () => void handleContinue(), variant: 'primary', disabled: busy },
        { id: 'PF3', label: 'F3=Back', onClick: () => navigate('/menu') },
        { id: 'PF4', label: 'F4=Clear', onClick: handleClear },
      ]}
    >
      <div style={{ maxWidth: 560, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="bms-field">
          <label className="bms-label" htmlFor="bil00-acct">
            Enter Acct ID :
          </label>
          <input
            id="bil00-acct"
            data-testid="ACTIDIN"
            className="bms-input"
            maxLength={11}
            autoFocus
            value={acctIdInput}
            onChange={(e) => setAcctIdInput(e.target.value)}
            style={{ width: 160 }}
          />
        </div>

        <hr className="bms-divider" />

        <div className="bms-field">
          <span className="bms-label">Your current balance is :</span>
          <span className="bms-output" data-testid="CURBAL">
            {currBal}
          </span>
        </div>

        <div className="bms-field">
          <label className="bms-label" htmlFor="bil00-confirm">
            Do you want to pay your balance now (Y/N) :
          </label>
          <input
            id="bil00-confirm"
            data-testid="CONFIRM"
            className="bms-input"
            maxLength={1}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            style={{ width: 48, textAlign: 'center' }}
          />
        </div>
      </div>
    </BmsScreen>
  );
}
