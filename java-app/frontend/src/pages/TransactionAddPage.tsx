import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import {
  ApiClientError,
  TransactionCategoryDto,
  TransactionTypeDto,
} from '../types/api';
import {
  formatCobolTranAmount,
  TransactionAddValues,
  validateTransactionAdd,
} from '../validation/validators';

const EMPTY_FORM: TransactionAddValues = {
  acctId: '',
  cardNum: '',
  typeCd: '',
  catCd: '',
  source: '',
  description: '',
  amount: '',
  origDate: '',
  procDate: '',
  merchantId: '',
  merchantName: '',
  merchantCity: '',
  merchantZip: '',
  confirm: '',
};

export const TransactionAddPage: React.FC = () => {
  const [form, setForm] = useState<TransactionAddValues>(EMPTY_FORM);
  const [types, setTypes] = useState<TransactionTypeDto[]>([]);
  const [categories, setCategories] = useState<TransactionCategoryDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(
    'Enter Account # or Card # and transaction details, confirm Y, then press ENTER',
  );
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    Promise.all([api.listTransactionTypes(), api.listTransactionCategories()])
      .then(([t, c]) => {
        setTypes(t);
        setCategories(c);
      })
      .catch(() => {
        // Optional helper lists
      });
  }, []);

  const update = <K extends keyof TransactionAddValues>(k: K, v: TransactionAddValues[K]) => {
    setForm((prev) => ({ ...prev, [k]: v }));
  };

  const handleClear = () => {
    setForm(EMPTY_FORM);
    setError(null);
    setErrorField(null);
    setInfo(null);
  };

  const handleCopyLast = async () => {
    setError(null);
    setLoading(true);
    try {
      let pageNum = 0;
      let page = await api.listTransactions({ page: pageNum, size: 100 });
      while (page.hasNext && pageNum < 100) {
        pageNum += 1;
        page = await api.listTransactions({ page: pageNum, size: 100 });
      }
      const last = page.content[page.content.length - 1];
      if (!last) {
        setError('No previous transaction available to copy');
        return;
      }
      setForm((prev) => ({
        acctId: prev.acctId,
        cardNum: prev.cardNum,
        typeCd: last.typeCd,
        catCd: String(last.catCd).padStart(4, '0'),
        source: last.source,
        description: last.description,
        amount: formatCobolTranAmount(last.amount.toFixed(2)),
        origDate: last.origTs.slice(0, 10),
        procDate: last.procTs.slice(0, 10),
        merchantId: String(last.merchantId),
        merchantName: last.merchantName,
        merchantCity: last.merchantCity,
        merchantZip: last.merchantZip,
        confirm: '',
      }));
      setInfo('Copied fields from last transaction');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to copy last transaction');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async () => {
    setError(null);
    setErrorField(null);
    setInfo(null);

    const check = validateTransactionAdd(form);
    if (!check.valid) {
      setError(check.message ?? 'Invalid transaction');
      setErrorField(check.field ?? null);
      return;
    }

    setLoading(true);
    try {
      const resp = await api.createTransaction({
        acctId: form.acctId.trim() || undefined,
        cardNum: form.cardNum.trim() || undefined,
        typeCd: form.typeCd.trim(),
        catCd: form.catCd.trim(),
        source: form.source.trim(),
        description: form.description.trim(),
        amount: formatCobolTranAmount(form.amount),
        origDate: form.origDate.trim(),
        procDate: form.procDate.trim(),
        merchantId: form.merchantId.trim(),
        merchantName: form.merchantName.trim(),
        merchantCity: form.merchantCity.trim(),
        merchantZip: form.merchantZip.trim(),
        confirm: form.confirm.trim().toUpperCase(),
      });
      setForm(EMPTY_FORM);
      setInfo(resp.message);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
        setErrorField(err.field);
      } else {
        setError('Unable to Add Transaction...');
      }
    } finally {
      setLoading(false);
    }
  };

  const fieldCls = (name: string) => `field ${errorField === name ? 'field-error' : ''}`;

  return (
    <BmsScreen
      tranId="CT02"
      programName="COTRN02C"
      title="Add Transaction"
      errorMessage={error}
      infoMessage={info}
      pfKeys={[
        {
          key: 'ENTER',
          label: loading ? 'Submitting...' : 'Continue',
          testId: 'pf-enter',
          onClick: handleSubmit,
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
          label: 'Copy Last Tran.',
          testId: 'pf5',
          onClick: handleCopyLast,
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
        <h2 className="form-section-title">Account / Card Key</h2>
        <div className="form-grid">
          <div className={fieldCls('acctId')}>
            <label htmlFor="tran-add-acct">Enter Acct #:</label>
            <input
              id="tran-add-acct"
              data-testid="tran-acctId"
              maxLength={11}
              value={form.acctId}
              onChange={(e) => update('acctId', e.target.value)}
              placeholder="00000000001 (or leave blank)"
              autoFocus
            />
          </div>
          <div className={fieldCls('cardNum')}>
            <label htmlFor="tran-add-card">(or) Card #:</label>
            <input
              id="tran-add-card"
              data-testid="tran-cardNum"
              maxLength={16}
              value={form.cardNum}
              onChange={(e) => update('cardNum', e.target.value)}
              placeholder="4000000000000001"
            />
          </div>
        </div>
      </div>

      <div className="form-section">
        <h2 className="form-section-title">Transaction Details</h2>
        <div className="form-grid-3">
          <div className={fieldCls('typeCd')}>
            <label htmlFor="tran-add-type">Type CD:</label>
            <input
              id="tran-add-type"
              data-testid="tran-typeCd"
              list="tran-type-list"
              maxLength={2}
              value={form.typeCd}
              onChange={(e) => update('typeCd', e.target.value)}
              placeholder="01"
            />
            <datalist id="tran-type-list">
              {types.map((t) => (
                <option key={t.typeCd} value={t.typeCd}>
                  {t.typeCd} - {t.description}
                </option>
              ))}
            </datalist>
          </div>
          <div className={fieldCls('catCd')}>
            <label htmlFor="tran-add-cat">Category CD:</label>
            <input
              id="tran-add-cat"
              data-testid="tran-catCd"
              list="tran-cat-list"
              maxLength={4}
              value={form.catCd}
              onChange={(e) => update('catCd', e.target.value)}
              placeholder="0001"
            />
            <datalist id="tran-cat-list">
              {categories
                .filter((c) => !form.typeCd || c.typeCd === form.typeCd)
                .map((c) => (
                  <option key={`${c.typeCd}-${c.catCd}`} value={c.catCd}>
                    {c.catCd} - {c.description}
                  </option>
                ))}
            </datalist>
          </div>
          <div className={fieldCls('source')}>
            <label htmlFor="tran-add-src">Source:</label>
            <input
              id="tran-add-src"
              data-testid="tran-source"
              maxLength={10}
              value={form.source}
              onChange={(e) => update('source', e.target.value)}
              placeholder="ONLINE"
            />
          </div>
          <div className={fieldCls('description')} style={{ gridColumn: 'span 2' }}>
            <label htmlFor="tran-add-desc">Description:</label>
            <input
              id="tran-add-desc"
              data-testid="tran-description"
              maxLength={60}
              value={form.description}
              onChange={(e) => update('description', e.target.value)}
            />
          </div>
          <div className={fieldCls('amount')}>
            <label htmlFor="tran-add-amt">Amount (-99999999.99):</label>
            <input
              id="tran-add-amt"
              data-testid="tran-amount"
              value={form.amount}
              onChange={(e) => update('amount', e.target.value)}
              placeholder="125.50"
            />
          </div>
          <div className={fieldCls('origDate')}>
            <label htmlFor="tran-add-orig">Orig Date (YYYY-MM-DD):</label>
            <input
              id="tran-add-orig"
              data-testid="tran-origDate"
              maxLength={10}
              value={form.origDate}
              onChange={(e) => update('origDate', e.target.value)}
              placeholder="2026-12-22"
            />
          </div>
          <div className={fieldCls('procDate')}>
            <label htmlFor="tran-add-proc">Proc Date (YYYY-MM-DD):</label>
            <input
              id="tran-add-proc"
              data-testid="tran-procDate"
              maxLength={10}
              value={form.procDate}
              onChange={(e) => update('procDate', e.target.value)}
              placeholder="2026-12-22"
            />
          </div>
          <div className={fieldCls('merchantId')}>
            <label htmlFor="tran-add-mid">Merchant ID:</label>
            <input
              id="tran-add-mid"
              data-testid="tran-merchantId"
              maxLength={9}
              value={form.merchantId}
              onChange={(e) => update('merchantId', e.target.value)}
            />
          </div>
          <div className={fieldCls('merchantName')}>
            <label htmlFor="tran-add-mname">Merchant Name:</label>
            <input
              id="tran-add-mname"
              data-testid="tran-merchantName"
              maxLength={30}
              value={form.merchantName}
              onChange={(e) => update('merchantName', e.target.value)}
            />
          </div>
          <div className={fieldCls('merchantCity')}>
            <label htmlFor="tran-add-mcity">Merchant City:</label>
            <input
              id="tran-add-mcity"
              data-testid="tran-merchantCity"
              maxLength={25}
              value={form.merchantCity}
              onChange={(e) => update('merchantCity', e.target.value)}
            />
          </div>
          <div className={fieldCls('merchantZip')}>
            <label htmlFor="tran-add-mzip">Merchant Zip:</label>
            <input
              id="tran-add-mzip"
              data-testid="tran-merchantZip"
              maxLength={10}
              value={form.merchantZip}
              onChange={(e) => update('merchantZip', e.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="form-section">
        <div className={fieldCls('confirm')} style={{ maxWidth: 360 }}>
          <label htmlFor="tran-add-confirm">
            You are about to add this transaction. Please confirm (Y/N):
          </label>
          <input
            id="tran-add-confirm"
            data-testid="tran-confirm"
            maxLength={1}
            value={form.confirm}
            onChange={(e) => update('confirm', e.target.value.toUpperCase())}
            placeholder="Y or N"
          />
        </div>
      </div>
    </BmsScreen>
  );
};
