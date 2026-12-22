import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import type { AccountViewResponse } from '../types';
import { formatMoneyDisplay, padAcctId, validateAccountIdSearch } from '../validation/validators';

function formatSsn(ssn: number): string {
  const s = String(ssn).padStart(9, '0');
  return `${s.slice(0, 3)}-${s.slice(3, 5)}-${s.slice(5, 9)}`;
}

export function AccountViewScreen() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [acctIdInput, setAcctIdInput] = useState(searchParams.get('acctId') ?? '');
  const [data, setData] = useState<AccountViewResponse | null>(null);
  const [infoMsg, setInfoMsg] = useState('Enter or update id of account to display');
  const [errMsg, setErrMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const fetchAccount = useCallback(async (idRaw: string) => {
    const vErr = validateAccountIdSearch(idRaw);
    if (vErr) {
      setErrMsg(vErr.error);
      setData(null);
      return;
    }
    setBusy(true);
    setErrMsg('');
    try {
      const res = await api.getAccount(padAcctId(idRaw.trim()));
      setData(res);
      setInfoMsg('Displaying details of given Account');
    } catch (err) {
      setData(null);
      setErrMsg(err instanceof ApiError ? err.message : 'Error reading account card xref File');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    const initial = searchParams.get('acctId');
    if (initial) {
      void fetchAccount(initial);
    }
  }, [searchParams, fetchAccount]);

  const a = data?.account;
  const c = data?.customer;

  return (
    <BmsScreen
      trnName="CAVW"
      pgmName="COACTVWC"
      heading="View Account"
      infoMsg={infoMsg}
      showInfoMsg
      errMsg={errMsg}
      onSubmit={() => void fetchAccount(acctIdInput)}
      fkeys={[
        { id: 'ENTER', label: 'ENTER=Process', onClick: () => void fetchAccount(acctIdInput), variant: 'primary', disabled: busy },
        { id: 'PF3', label: 'F3=Exit', onClick: () => navigate('/menu') },
      ]}
    >
      <div className="bms-grid-2">
        <div className="bms-field">
          <label className="bms-label" htmlFor="acctvw-id">
            Account Number :
          </label>
          <input
            id="acctvw-id"
            data-testid="ACCTSID"
            className="bms-input"
            maxLength={11}
            autoFocus
            value={acctIdInput}
            onChange={(e) => setAcctIdInput(e.target.value)}
            style={{ width: 150 }}
          />
        </div>
        <div className="bms-field">
          <span className="bms-label">Active Y/N :</span>
          <span className="bms-output" data-testid="ACSTTUS">
            {a?.activeStatus ?? ''}
          </span>
        </div>

        <div className="bms-field">
          <span className="bms-label">Opened :</span>
          <span className="bms-output" data-testid="ADTOPEN">
            {a?.openDate ?? ''}
          </span>
        </div>
        <div className="bms-field">
          <span className="bms-label">Credit Limit :</span>
          <span className="bms-output" data-testid="ACRDLIM">
            {a ? formatMoneyDisplay(a.creditLimit) : ''}
          </span>
        </div>

        <div className="bms-field">
          <span className="bms-label">Expiry :</span>
          <span className="bms-output" data-testid="AEXPDT">
            {a?.expirationDate ?? ''}
          </span>
        </div>
        <div className="bms-field">
          <span className="bms-label">Cash Credit Limit :</span>
          <span className="bms-output" data-testid="ACSHLIM">
            {a ? formatMoneyDisplay(a.cashCreditLimit) : ''}
          </span>
        </div>

        <div className="bms-field">
          <span className="bms-label">Reissue :</span>
          <span className="bms-output" data-testid="AREISDT">
            {a?.reissueDate ?? ''}
          </span>
        </div>
        <div className="bms-field">
          <span className="bms-label">Current Balance :</span>
          <span className="bms-output" data-testid="ACURBAL">
            {a ? formatMoneyDisplay(a.currBal) : ''}
          </span>
        </div>

        <div className="bms-field">
          <span className="bms-label">Account Group :</span>
          <span className="bms-output" data-testid="AADDGRP">
            {a?.groupId ?? ''}
          </span>
        </div>
        <div className="bms-field">
          <span className="bms-label">Current Cycle Credit :</span>
          <span className="bms-output" data-testid="ACRCYCR">
            {a ? formatMoneyDisplay(a.currCycCredit) : ''}
          </span>
        </div>

        <div className="bms-field" />
        <div className="bms-field">
          <span className="bms-label">Current Cycle Debit :</span>
          <span className="bms-output" data-testid="ACRCYDB">
            {a ? formatMoneyDisplay(a.currCycDebit) : ''}
          </span>
        </div>
      </div>

      <hr className="bms-divider" />
      <div className="bms-section-title">Customer Details</div>

      <div className="bms-grid-2">
        <div className="bms-field">
          <span className="bms-label">Customer Id :</span>
          <span className="bms-output" data-testid="ACSTNUM">
            {c ? String(c.custId).padStart(9, '0') : ''}
          </span>
        </div>
        <div className="bms-field">
          <span className="bms-label">SSN :</span>
          <span className="bms-output" data-testid="ACSTSSN">
            {c ? formatSsn(c.ssn) : ''}
          </span>
        </div>

        <div className="bms-field">
          <span className="bms-label">Date of Birth :</span>
          <span className="bms-output" data-testid="ACSTDOB">
            {c?.dob ?? ''}
          </span>
        </div>
        <div className="bms-field">
          <span className="bms-label">FICO Score :</span>
          <span className="bms-output" data-testid="ACSTFCO">
            {c ? String(c.ficoCreditScore) : ''}
          </span>
        </div>
      </div>

      <div className="bms-grid-3">
        <div className="bms-field-col">
          <span className="bms-label-sm">First Name</span>
          <span className="bms-output" data-testid="ACSFNAM">
            {c?.firstName ?? ''}
          </span>
        </div>
        <div className="bms-field-col">
          <span className="bms-label-sm">Middle Name</span>
          <span className="bms-output" data-testid="ACSMNAM">
            {c?.middleName ?? ''}
          </span>
        </div>
        <div className="bms-field-col">
          <span className="bms-label-sm">Last Name</span>
          <span className="bms-output" data-testid="ACSLNAM">
            {c?.lastName ?? ''}
          </span>
        </div>
      </div>

      <div className="bms-grid-2">
        <div className="bms-field">
          <span className="bms-label">Address 1 :</span>
          <span className="bms-output" data-testid="ACSADL1">
            {c?.addrLine1 ?? ''}
          </span>
        </div>
        <div className="bms-field">
          <span className="bms-label">State :</span>
          <span className="bms-output" data-testid="ACSSTTE">
            {c?.addrStateCd ?? ''}
          </span>
        </div>

        <div className="bms-field">
          <span className="bms-label">Address 2 :</span>
          <span className="bms-output" data-testid="ACSADL2">
            {c?.addrLine2 ?? ''}
          </span>
        </div>
        <div className="bms-field">
          <span className="bms-label">Zip :</span>
          <span className="bms-output" data-testid="ACSZIPC">
            {c?.addrZip ?? ''}
          </span>
        </div>

        <div className="bms-field">
          <span className="bms-label">City :</span>
          <span className="bms-output" data-testid="ACSCITY">
            {c?.addrLine3 ?? ''}
          </span>
        </div>
        <div className="bms-field">
          <span className="bms-label">Country :</span>
          <span className="bms-output" data-testid="ACSCTRY">
            {c?.addrCountryCd ?? ''}
          </span>
        </div>

        <div className="bms-field">
          <span className="bms-label">Phone 1 :</span>
          <span className="bms-output" data-testid="ACSPHN1">
            {c?.phoneNum1 ?? ''}
          </span>
        </div>
        <div className="bms-field">
          <span className="bms-label">Government Issued Id :</span>
          <span className="bms-output" data-testid="ACSGOVT">
            {c?.govtIssuedId ?? ''}
          </span>
        </div>

        <div className="bms-field">
          <span className="bms-label">Phone 2 :</span>
          <span className="bms-output" data-testid="ACSPHN2">
            {c?.phoneNum2 ?? ''}
          </span>
        </div>
        <div className="bms-field">
          <span className="bms-label">EFT Account Id :</span>
          <span className="bms-output" data-testid="ACSEFTC">
            {c?.eftAccountId ?? ''}
          </span>
        </div>

        <div className="bms-field">
          <span className="bms-label">Primary Card Holder :</span>
          <span className="bms-output" data-testid="ACSPFLG">
            {c?.priCardHolderInd ?? ''}
          </span>
        </div>
      </div>
    </BmsScreen>
  );
}
