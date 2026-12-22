import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import type { Transaction } from '../types';
import { formatMoneyDisplay, validateTranIdSearch } from '../validation/validators';

export function TransactionViewScreen() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [tranIdIn, setTranIdIn] = useState(searchParams.get('tranId') ?? '');
  const [tx, setTx] = useState<Transaction | null>(null);
  const [errMsg, setErrMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const fetchTran = useCallback(async (idRaw: string) => {
    const vErr = validateTranIdSearch(idRaw);
    if (vErr) {
      setErrMsg(vErr.error);
      setTx(null);
      return;
    }
    setBusy(true);
    setErrMsg('');
    try {
      const res = await api.getTransaction(idRaw.trim());
      setTx(res);
    } catch (err) {
      setTx(null);
      setErrMsg(err instanceof ApiError ? err.message : 'Unable to lookup Transaction...');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    const initial = searchParams.get('tranId');
    if (initial) {
      void fetchTran(initial);
    }
  }, [searchParams, fetchTran]);

  const handleClear = () => {
    setTranIdIn('');
    setTx(null);
    setErrMsg('');
  };

  return (
    <BmsScreen
      trnName="CT01"
      pgmName="COTRN01C"
      heading="View Transaction"
      errMsg={errMsg}
      onSubmit={() => void fetchTran(tranIdIn)}
      fkeys={[
        { id: 'ENTER', label: 'ENTER=Fetch', onClick: () => void fetchTran(tranIdIn), variant: 'primary', disabled: busy },
        { id: 'PF3', label: 'F3=Back', onClick: () => navigate('/menu') },
        { id: 'PF4', label: 'F4=Clear', onClick: handleClear },
        { id: 'PF5', label: 'F5=Browse Tran.', onClick: () => navigate('/transactions') },
      ]}
    >
      <div className="bms-field">
        <label className="bms-label" htmlFor="trn01-id">
          Enter Tran ID :
        </label>
        <input
          id="trn01-id"
          data-testid="TRNIDIN"
          className="bms-input"
          maxLength={16}
          autoFocus
          value={tranIdIn}
          onChange={(e) => setTranIdIn(e.target.value)}
          style={{ width: 200 }}
        />
      </div>

      <hr className="bms-divider" />

      <div className="bms-grid-2">
        <div className="bms-field">
          <span className="bms-label">Transaction ID :</span>
          <span className="bms-output" data-testid="TRNID">
            {tx?.tranId ?? ''}
          </span>
        </div>
        <div className="bms-field">
          <span className="bms-label">Card Number :</span>
          <span className="bms-output" data-testid="CARDNUM">
            {tx?.cardNum ?? ''}
          </span>
        </div>
      </div>

      <div className="bms-grid-3">
        <div className="bms-field">
          <span className="bms-label-sm">Type CD :</span>
          <span className="bms-output" data-testid="TTYPCD">
            {tx?.typeCd ?? ''}
          </span>
        </div>
        <div className="bms-field">
          <span className="bms-label-sm">Category CD :</span>
          <span className="bms-output" data-testid="TCATCD">
            {tx ? String(tx.catCd).padStart(4, '0') : ''}
          </span>
        </div>
        <div className="bms-field">
          <span className="bms-label-sm">Source :</span>
          <span className="bms-output" data-testid="TRNSRC">
            {tx?.source ?? ''}
          </span>
        </div>
      </div>

      <div className="bms-field">
        <span className="bms-label">Description :</span>
        <span className="bms-output" data-testid="TDESC">
          {tx?.desc ?? ''}
        </span>
      </div>

      <div className="bms-grid-3">
        <div className="bms-field">
          <span className="bms-label-sm">Amount :</span>
          <span className="bms-output" data-testid="TRNAMT">
            {tx ? formatMoneyDisplay(tx.amt) : ''}
          </span>
        </div>
        <div className="bms-field">
          <span className="bms-label-sm">Orig Date :</span>
          <span className="bms-output" data-testid="TORIGDT">
            {tx ? tx.origTs.slice(0, 10) : ''}
          </span>
        </div>
        <div className="bms-field">
          <span className="bms-label-sm">Proc Date :</span>
          <span className="bms-output" data-testid="TPROCDT">
            {tx ? tx.procTs.slice(0, 10) : ''}
          </span>
        </div>
      </div>

      <div className="bms-grid-2">
        <div className="bms-field">
          <span className="bms-label">Merchant ID :</span>
          <span className="bms-output" data-testid="MID">
            {tx ? String(tx.merchantId) : ''}
          </span>
        </div>
        <div className="bms-field">
          <span className="bms-label">Merchant Name :</span>
          <span className="bms-output" data-testid="MNAME">
            {tx?.merchantName ?? ''}
          </span>
        </div>

        <div className="bms-field">
          <span className="bms-label">Merchant City :</span>
          <span className="bms-output" data-testid="MCITY">
            {tx?.merchantCity ?? ''}
          </span>
        </div>
        <div className="bms-field">
          <span className="bms-label">Merchant Zip :</span>
          <span className="bms-output" data-testid="MZIP">
            {tx?.merchantZip ?? ''}
          </span>
        </div>
      </div>
    </BmsScreen>
  );
}
