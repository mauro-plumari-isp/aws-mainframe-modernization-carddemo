import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import { validateTransactionAdd, type TransactionAddFields } from '../validation/validators';

const EMPTY_FORM: TransactionAddFields = {
  acctId: '',
  cardNum: '',
  typeCd: '',
  catCd: '',
  source: '',
  desc: '',
  amt: '',
  origDate: '',
  procDate: '',
  merchantId: '',
  merchantName: '',
  merchantCity: '',
  merchantZip: '',
  confirm: '',
};

export function TransactionAddScreen() {
  const navigate = useNavigate();
  const [form, setForm] = useState<TransactionAddFields>(EMPTY_FORM);
  const [lastSubmitted, setLastSubmitted] = useState<TransactionAddFields | null>(null);
  const [errMsg, setErrMsg] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

  const setField = <K extends keyof TransactionAddFields>(key: K, val: string) => {
    setForm((prev) => ({ ...prev, [key]: val }));
  };

  const handleSubmit = async () => {
    const vErr = validateTransactionAdd(form);
    if (vErr) {
      setIsSuccess(false);
      setErrMsg(vErr.error);
      return;
    }
    setBusy(true);
    setErrMsg('');
    setIsSuccess(false);
    try {
      const res = await api.createTransaction({
        acctId: form.acctId.trim() ? form.acctId.trim() : null,
        cardNum: form.cardNum.trim() ? form.cardNum.trim() : null,
        typeCd: form.typeCd.trim(),
        catCd: form.catCd.trim(),
        source: form.source.trim(),
        desc: form.desc.trim(),
        amt: form.amt.trim(),
        origDate: form.origDate.trim(),
        procDate: form.procDate.trim(),
        merchantId: form.merchantId.trim(),
        merchantName: form.merchantName.trim(),
        merchantCity: form.merchantCity.trim(),
        merchantZip: form.merchantZip.trim(),
        confirm: form.confirm.trim().toUpperCase(),
      });
      setLastSubmitted({ ...form, confirm: '' });
      setForm(EMPTY_FORM);
      setIsSuccess(true);
      setErrMsg(res.message);
    } catch (err) {
      setIsSuccess(false);
      setErrMsg(err instanceof ApiError ? err.message : 'Unable to Add Transaction...');
    } finally {
      setBusy(false);
    }
  };

  const handleClear = () => {
    setForm(EMPTY_FORM);
    setErrMsg('');
    setIsSuccess(false);
  };

  const handleCopyLast = async () => {
    if (lastSubmitted) {
      setForm((prev) => ({
        ...lastSubmitted,
        acctId: prev.acctId,
        cardNum: prev.cardNum,
        confirm: '',
      }));
      setErrMsg('');
      return;
    }
    setBusy(true);
    try {
      const firstPage = await api.listTransactions({ page: 1 });
      const lastPageNum = Math.max(1, Math.ceil(firstPage.total / Math.max(1, firstPage.pageSize)));
      const pageData = lastPageNum > 1 ? await api.listTransactions({ page: lastPageNum }) : firstPage;
      const last = pageData.items[pageData.items.length - 1];
      if (!last) {
        setErrMsg('Transaction ID NOT found...');
        return;
      }
      setForm((prev) => ({
        acctId: prev.acctId,
        cardNum: prev.cardNum,
        typeCd: last.typeCd,
        catCd: String(last.catCd).padStart(4, '0'),
        source: last.source,
        desc: last.desc,
        amt: last.amt,
        origDate: last.origTs.slice(0, 10),
        procDate: last.procTs.slice(0, 10),
        merchantId: String(last.merchantId),
        merchantName: last.merchantName,
        merchantCity: last.merchantCity,
        merchantZip: last.merchantZip,
        confirm: '',
      }));
      setErrMsg('');
    } catch (err) {
      setErrMsg(err instanceof ApiError ? err.message : 'Unable to lookup Transaction...');
    } finally {
      setBusy(false);
    }
  };

  return (
    <BmsScreen
      trnName="CT02"
      pgmName="COTRN02C"
      heading="Add Transaction"
      errMsg={errMsg}
      errIsSuccess={isSuccess}
      onSubmit={() => void handleSubmit()}
      fkeys={[
        { id: 'ENTER', label: 'ENTER=Continue', onClick: () => void handleSubmit(), variant: 'primary', disabled: busy },
        { id: 'PF3', label: 'F3=Back', onClick: () => navigate('/menu') },
        { id: 'PF4', label: 'F4=Clear', onClick: handleClear },
        { id: 'PF5', label: 'F5=Copy Last Tran.', onClick: () => void handleCopyLast(), disabled: busy },
      ]}
    >
      <div className="bms-grid-2">
        <div className="bms-field">
          <label className="bms-label" htmlFor="trn02-acct">
            Enter Acct # :
          </label>
          <input
            id="trn02-acct"
            data-testid="ACTIDIN"
            className="bms-input"
            maxLength={11}
            autoFocus
            value={form.acctId}
            onChange={(e) => setField('acctId', e.target.value)}
            style={{ width: 150 }}
          />
        </div>
        <div className="bms-field">
          <label className="bms-label" htmlFor="trn02-card">
            (or) Card # :
          </label>
          <input
            id="trn02-card"
            data-testid="CARDNIN"
            className="bms-input"
            maxLength={16}
            value={form.cardNum}
            onChange={(e) => setField('cardNum', e.target.value)}
            style={{ width: 190 }}
          />
        </div>
      </div>

      <hr className="bms-divider" />

      <div className="bms-grid-3">
        <div className="bms-field">
          <span className="bms-label-sm">Type CD :</span>
          <input data-testid="TTYPCD" className="bms-input" maxLength={2} value={form.typeCd} onChange={(e) => setField('typeCd', e.target.value)} style={{ width: 56 }} />
        </div>
        <div className="bms-field">
          <span className="bms-label-sm">Category CD :</span>
          <input data-testid="TCATCD" className="bms-input" maxLength={4} value={form.catCd} onChange={(e) => setField('catCd', e.target.value)} style={{ width: 76 }} />
        </div>
        <div className="bms-field">
          <span className="bms-label-sm">Source :</span>
          <input data-testid="TRNSRC" className="bms-input" maxLength={10} value={form.source} onChange={(e) => setField('source', e.target.value)} style={{ width: 120 }} />
        </div>
      </div>

      <div className="bms-field">
        <span className="bms-label">Description :</span>
        <input data-testid="TDESC" className="bms-input" maxLength={60} value={form.desc} onChange={(e) => setField('desc', e.target.value)} style={{ flex: 1 }} />
      </div>

      <div className="bms-grid-3">
        <div className="bms-field">
          <span className="bms-label-sm">Amount :</span>
          <input data-testid="TRNAMT" className="bms-input" maxLength={12} placeholder="-99999999.99" value={form.amt} onChange={(e) => setField('amt', e.target.value)} style={{ width: 136 }} />
        </div>
        <div className="bms-field">
          <span className="bms-label-sm">Orig Date :</span>
          <input data-testid="TORIGDT" className="bms-input" maxLength={10} placeholder="YYYY-MM-DD" value={form.origDate} onChange={(e) => setField('origDate', e.target.value)} style={{ width: 118 }} />
        </div>
        <div className="bms-field">
          <span className="bms-label-sm">Proc Date :</span>
          <input data-testid="TPROCDT" className="bms-input" maxLength={10} placeholder="YYYY-MM-DD" value={form.procDate} onChange={(e) => setField('procDate', e.target.value)} style={{ width: 118 }} />
        </div>
      </div>

      <div className="bms-grid-2">
        <div className="bms-field">
          <span className="bms-label">Merchant ID :</span>
          <input data-testid="MID" className="bms-input" maxLength={9} value={form.merchantId} onChange={(e) => setField('merchantId', e.target.value)} style={{ width: 130 }} />
        </div>
        <div className="bms-field">
          <span className="bms-label">Merchant Name :</span>
          <input data-testid="MNAME" className="bms-input" maxLength={30} value={form.merchantName} onChange={(e) => setField('merchantName', e.target.value)} style={{ flex: 1 }} />
        </div>

        <div className="bms-field">
          <span className="bms-label">Merchant City :</span>
          <input data-testid="MCITY" className="bms-input" maxLength={25} value={form.merchantCity} onChange={(e) => setField('merchantCity', e.target.value)} style={{ flex: 1 }} />
        </div>
        <div className="bms-field">
          <span className="bms-label">Merchant Zip :</span>
          <input data-testid="MZIP" className="bms-input" maxLength={10} value={form.merchantZip} onChange={(e) => setField('merchantZip', e.target.value)} style={{ width: 120 }} />
        </div>
      </div>

      <div className="bms-field" style={{ marginTop: 8 }}>
        <label className="bms-label" htmlFor="trn02-confirm">
          Confirm to add this transaction (Y/N) :
        </label>
        <input
          id="trn02-confirm"
          data-testid="CONFIRM"
          className="bms-input"
          maxLength={1}
          value={form.confirm}
          onChange={(e) => setField('confirm', e.target.value)}
          style={{ width: 48, textAlign: 'center' }}
        />
      </div>
    </BmsScreen>
  );
}
