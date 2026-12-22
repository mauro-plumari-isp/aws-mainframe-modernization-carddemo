import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import { AccountView, ApiClientError } from '../types/api';
import {
  AccountFormValues,
  validateAccountId,
  validateAccountUpdate,
} from '../validation/validators';

function toFormValues(view: AccountView): AccountFormValues {
  return {
    activeStatus: view.account.activeStatus ?? 'Y',
    currBal: view.account.currBal.toFixed(2),
    creditLimit: view.account.creditLimit.toFixed(2),
    cashCreditLimit: view.account.cashCreditLimit.toFixed(2),
    openDate: view.account.openDate ?? '',
    expirationDate: view.account.expirationDate ?? '',
    reissueDate: view.account.reissueDate ?? '',
    currCycCredit: view.account.currCycCredit.toFixed(2),
    currCycDebit: view.account.currCycDebit.toFixed(2),
    groupId: view.account.groupId ?? '',
    firstName: view.customer.firstName ?? '',
    middleName: view.customer.middleName ?? '',
    lastName: view.customer.lastName ?? '',
    addrLine1: view.customer.addrLine1 ?? '',
    addrLine2: view.customer.addrLine2 ?? '',
    addrLine3: view.customer.addrLine3 ?? '',
    addrStateCd: view.customer.addrStateCd ?? '',
    addrCountryCd: view.customer.addrCountryCd ?? 'USA',
    addrZip: (view.customer.addrZip ?? '').slice(0, 5),
    phoneNum1: view.customer.phoneNum1 ?? '',
    phoneNum2: view.customer.phoneNum2 ?? '',
    ssn: view.customer.ssn ?? '',
    govtIssuedId: view.customer.govtIssuedId ?? '',
    dob: view.customer.dob ?? '',
    eftAccountId: view.customer.eftAccountId ?? '',
    priCardHolderInd: view.customer.priCardHolderInd ?? 'Y',
    ficoCreditScore: String(view.customer.ficoCreditScore ?? ''),
  };
}

export const AccountUpdatePage: React.FC = () => {
  const { acctId: routeAcctId } = useParams<{ acctId?: string }>();
  const [acctId, setAcctId] = useState(routeAcctId ?? '');
  const [loaded, setLoaded] = useState<AccountView | null>(null);
  const [form, setForm] = useState<AccountFormValues | null>(null);
  const [validated, setValidated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>('Enter Account Number to fetch and update');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const fetchAccount = useCallback(async (id: string) => {
    setError(null);
    setErrorField(null);
    setInfo(null);
    setValidated(false);
    const check = validateAccountId(id, true);
    if (!check.valid) {
      setError(check.message ?? 'Invalid Account Number');
      setErrorField('acctId');
      return;
    }
    setLoading(true);
    try {
      const resp = await api.getAccount(id.trim());
      setLoaded(resp);
      setForm(toFormValues(resp));
      setInfo('Modify fields and press ENTER to validate, then F5 to save');
    } catch (err) {
      setLoaded(null);
      setForm(null);
      setError(err instanceof ApiClientError ? err.message : 'Unable to fetch account');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (routeAcctId) {
      setAcctId(routeAcctId);
      fetchAccount(routeAcctId);
    }
  }, [routeAcctId, fetchAccount]);

  const updateField = <K extends keyof AccountFormValues>(key: K, value: AccountFormValues[K]) => {
    setValidated(false);
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  const handleProcess = () => {
    if (!loaded || !form) {
      fetchAccount(acctId);
      return;
    }
    setError(null);
    setErrorField(null);
    const check = validateAccountUpdate(form);
    if (!check.valid) {
      setValidated(false);
      setError(check.message ?? 'Validation failed');
      setErrorField(check.field ?? null);
      return;
    }
    setValidated(true);
    setInfo('Changes validated. Press F5 to save changes to database.');
  };

  const handleSave = async () => {
    if (!loaded || !form) return;
    setError(null);
    setErrorField(null);
    const check = validateAccountUpdate(form);
    if (!check.valid) {
      setError(check.message ?? 'Validation failed');
      setErrorField(check.field ?? null);
      return;
    }
    setLoading(true);
    try {
      const acctKey = String(loaded.account.acctId).padStart(11, '0');
      const resp = await api.updateAccount(acctKey, {
        account: {
          activeStatus: form.activeStatus.trim().toUpperCase(),
          currBal: form.currBal.trim(),
          creditLimit: form.creditLimit.trim(),
          cashCreditLimit: form.cashCreditLimit.trim(),
          openDate: form.openDate.trim(),
          expirationDate: form.expirationDate.trim(),
          reissueDate: form.reissueDate.trim(),
          currCycCredit: form.currCycCredit.trim(),
          currCycDebit: form.currCycDebit.trim(),
          groupId: form.groupId.trim(),
        },
        customer: {
          firstName: form.firstName.trim(),
          middleName: form.middleName.trim(),
          lastName: form.lastName.trim(),
          addrLine1: form.addrLine1.trim(),
          addrLine2: form.addrLine2.trim(),
          addrLine3: form.addrLine3.trim(),
          addrStateCd: form.addrStateCd.trim().toUpperCase(),
          addrCountryCd: form.addrCountryCd.trim().toUpperCase(),
          addrZip: form.addrZip.trim(),
          phoneNum1: form.phoneNum1.trim(),
          phoneNum2: form.phoneNum2.trim(),
          ssn: form.ssn.replace(/-/g, '').trim(),
          govtIssuedId: form.govtIssuedId.trim(),
          dob: form.dob.trim(),
          eftAccountId: form.eftAccountId.trim(),
          priCardHolderInd: form.priCardHolderInd.trim().toUpperCase(),
          ficoCreditScore: form.ficoCreditScore.trim(),
        },
      });
      setLoaded(resp);
      setForm(toFormValues(resp));
      setValidated(false);
      setInfo(resp.message ?? 'Changes committed to database');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
        setErrorField(err.field);
      } else {
        setError('Unable to update account');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    setError(null);
    setErrorField(null);
    setValidated(false);
    if (loaded) {
      setForm(toFormValues(loaded));
      setInfo('Changes cancelled');
    } else {
      setAcctId('');
    }
  };

  const fieldCls = (name: string) => `field ${errorField === name ? 'field-error' : ''}`;

  return (
    <BmsScreen
      tranId="CAUP"
      programName="COACTUPC"
      title="Update Account"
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
          disabled: loading || !form,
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
          onClick: () => navigate('/menu'),
        },
      ]}
    >
      <div className="form-section">
        <div className="form-row-inline">
          <div className={fieldCls('acctId')} style={{ minWidth: 240 }}>
            <label htmlFor="acct-upd-id">Account Number :</label>
            <input
              id="acct-upd-id"
              data-testid="account-acctId"
              type="text"
              maxLength={11}
              value={acctId}
              onChange={(e) => {
                setAcctId(e.target.value);
                setLoaded(null);
                setForm(null);
                setValidated(false);
              }}
              placeholder="00000000001"
              autoFocus
            />
          </div>
          <button
            type="button"
            className="pf-btn"
            data-testid="account-fetch"
            onClick={() => fetchAccount(acctId)}
            disabled={loading}
          >
            Fetch Account
          </button>
        </div>
      </div>

      {form && loaded && (
        <>
          <div className="form-section">
            <h2 className="form-section-title">Account Details</h2>
            <div className="form-grid-3">
              <div className={fieldCls('activeStatus')}>
                <label>Active Y/N</label>
                <input
                  data-testid="account-activeStatus"
                  maxLength={1}
                  value={form.activeStatus}
                  onChange={(e) => updateField('activeStatus', e.target.value.toUpperCase())}
                />
              </div>
              <div className={fieldCls('openDate')}>
                <label>Opened (YYYY-MM-DD)</label>
                <input
                  data-testid="account-openDate"
                  value={form.openDate}
                  onChange={(e) => updateField('openDate', e.target.value)}
                />
              </div>
              <div className={fieldCls('expirationDate')}>
                <label>Expiry (YYYY-MM-DD)</label>
                <input
                  data-testid="account-expirationDate"
                  value={form.expirationDate}
                  onChange={(e) => updateField('expirationDate', e.target.value)}
                />
              </div>
              <div className={fieldCls('reissueDate')}>
                <label>Reissue (YYYY-MM-DD)</label>
                <input
                  data-testid="account-reissueDate"
                  value={form.reissueDate}
                  onChange={(e) => updateField('reissueDate', e.target.value)}
                />
              </div>
              <div className={fieldCls('creditLimit')}>
                <label>Credit Limit</label>
                <input
                  data-testid="account-creditLimit"
                  value={form.creditLimit}
                  onChange={(e) => updateField('creditLimit', e.target.value)}
                />
              </div>
              <div className={fieldCls('cashCreditLimit')}>
                <label>Cash Credit Limit</label>
                <input
                  data-testid="account-cashCreditLimit"
                  value={form.cashCreditLimit}
                  onChange={(e) => updateField('cashCreditLimit', e.target.value)}
                />
              </div>
              <div className={fieldCls('currBal')}>
                <label>Current Balance</label>
                <input
                  data-testid="account-currBal"
                  value={form.currBal}
                  onChange={(e) => updateField('currBal', e.target.value)}
                />
              </div>
              <div className={fieldCls('currCycCredit')}>
                <label>Current Cycle Credit</label>
                <input
                  data-testid="account-currCycCredit"
                  value={form.currCycCredit}
                  onChange={(e) => updateField('currCycCredit', e.target.value)}
                />
              </div>
              <div className={fieldCls('currCycDebit')}>
                <label>Current Cycle Debit</label>
                <input
                  data-testid="account-currCycDebit"
                  value={form.currCycDebit}
                  onChange={(e) => updateField('currCycDebit', e.target.value)}
                />
              </div>
              <div className={fieldCls('groupId')}>
                <label>Account Group</label>
                <input
                  data-testid="account-groupId"
                  maxLength={10}
                  value={form.groupId}
                  onChange={(e) => updateField('groupId', e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="form-section">
            <h2 className="form-section-title">Customer Details (ID: {loaded.customer.custId})</h2>
            <div className="form-grid-3">
              <div className={fieldCls('firstName')}>
                <label>First Name</label>
                <input
                  data-testid="account-firstName"
                  value={form.firstName}
                  onChange={(e) => updateField('firstName', e.target.value)}
                />
              </div>
              <div className={fieldCls('middleName')}>
                <label>Middle Name</label>
                <input
                  data-testid="account-middleName"
                  value={form.middleName}
                  onChange={(e) => updateField('middleName', e.target.value)}
                />
              </div>
              <div className={fieldCls('lastName')}>
                <label>Last Name</label>
                <input
                  data-testid="account-lastName"
                  value={form.lastName}
                  onChange={(e) => updateField('lastName', e.target.value)}
                />
              </div>
              <div className={fieldCls('ssn')}>
                <label>SSN (9 digits)</label>
                <input
                  data-testid="account-ssn"
                  maxLength={11}
                  value={form.ssn}
                  onChange={(e) => updateField('ssn', e.target.value)}
                />
              </div>
              <div className={fieldCls('dob')}>
                <label>Date of Birth (YYYY-MM-DD)</label>
                <input
                  data-testid="account-dob"
                  value={form.dob}
                  onChange={(e) => updateField('dob', e.target.value)}
                />
              </div>
              <div className={fieldCls('ficoCreditScore')}>
                <label>FICO Score (300-850)</label>
                <input
                  data-testid="account-ficoCreditScore"
                  maxLength={3}
                  value={form.ficoCreditScore}
                  onChange={(e) => updateField('ficoCreditScore', e.target.value)}
                />
              </div>
              <div className={fieldCls('addrLine1')}>
                <label>Address Line 1</label>
                <input
                  data-testid="account-addrLine1"
                  value={form.addrLine1}
                  onChange={(e) => updateField('addrLine1', e.target.value)}
                />
              </div>
              <div className={fieldCls('addrLine2')}>
                <label>Address Line 2</label>
                <input
                  data-testid="account-addrLine2"
                  value={form.addrLine2}
                  onChange={(e) => updateField('addrLine2', e.target.value)}
                />
              </div>
              <div className={fieldCls('addrLine3')}>
                <label>City</label>
                <input
                  data-testid="account-addrLine3"
                  value={form.addrLine3}
                  onChange={(e) => updateField('addrLine3', e.target.value)}
                />
              </div>
              <div className={fieldCls('addrStateCd')}>
                <label>State (2-letter US)</label>
                <input
                  data-testid="account-addrStateCd"
                  maxLength={2}
                  value={form.addrStateCd}
                  onChange={(e) => updateField('addrStateCd', e.target.value.toUpperCase())}
                />
              </div>
              <div className={fieldCls('addrZip')}>
                <label>Zip (5 digits)</label>
                <input
                  data-testid="account-addrZip"
                  maxLength={5}
                  value={form.addrZip}
                  onChange={(e) => updateField('addrZip', e.target.value)}
                />
              </div>
              <div className={fieldCls('addrCountryCd')}>
                <label>Country</label>
                <input
                  data-testid="account-addrCountryCd"
                  maxLength={3}
                  value={form.addrCountryCd}
                  onChange={(e) => updateField('addrCountryCd', e.target.value.toUpperCase())}
                />
              </div>
              <div className={fieldCls('phoneNum1')}>
                <label>Phone 1 (999)999-9999</label>
                <input
                  data-testid="account-phoneNum1"
                  value={form.phoneNum1}
                  onChange={(e) => updateField('phoneNum1', e.target.value)}
                />
              </div>
              <div className={fieldCls('phoneNum2')}>
                <label>Phone 2 (999)999-9999</label>
                <input
                  data-testid="account-phoneNum2"
                  value={form.phoneNum2}
                  onChange={(e) => updateField('phoneNum2', e.target.value)}
                />
              </div>
              <div className={fieldCls('govtIssuedId')}>
                <label>Government Issued ID Ref</label>
                <input
                  data-testid="account-govtIssuedId"
                  value={form.govtIssuedId}
                  onChange={(e) => updateField('govtIssuedId', e.target.value)}
                />
              </div>
              <div className={fieldCls('eftAccountId')}>
                <label>EFT Account ID</label>
                <input
                  data-testid="account-eftAccountId"
                  value={form.eftAccountId}
                  onChange={(e) => updateField('eftAccountId', e.target.value)}
                />
              </div>
              <div className={fieldCls('priCardHolderInd')}>
                <label>Primary Card Holder Y/N</label>
                <input
                  data-testid="account-priCardHolderInd"
                  maxLength={1}
                  value={form.priCardHolderInd}
                  onChange={(e) => updateField('priCardHolderInd', e.target.value.toUpperCase())}
                />
              </div>
            </div>
          </div>
        </>
      )}
    </BmsScreen>
  );
};
