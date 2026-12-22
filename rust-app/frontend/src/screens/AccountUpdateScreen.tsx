import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import type { Account, Customer } from '../types';
import {
  formatMoneyDisplay,
  padAcctId,
  validateAccountIdSearch,
  validateAccountUpdateForm,
} from '../validation/validators';

function splitDate(iso: string): [string, string, string] {
  const parts = iso.split('-');
  return [parts[0] ?? '', parts[1] ?? '', parts[2] ?? ''];
}

function splitPhone(phone: string): [string, string, string] {
  const m = /\(?(\d{3})\)?[- ]?(\d{3})[- ]?(\d{4})/.exec(phone);
  return m ? [m[1], m[2], m[3]] : ['', '', ''];
}

function joinPhone(a: string, b: string, c: string): string {
  if (!a.trim() && !b.trim() && !c.trim()) return '';
  return `(${a.trim()})${b.trim()}-${c.trim()}`;
}

interface FormState {
  activeStatus: string;
  opnYear: string;
  opnMon: string;
  opnDay: string;
  expYear: string;
  expMon: string;
  expDay: string;
  risYear: string;
  risMon: string;
  risDay: string;
  creditLimit: string;
  cashCreditLimit: string;
  currBal: string;
  currCycCredit: string;
  currCycDebit: string;
  groupId: string;
  custId: string;
  ssn1: string;
  ssn2: string;
  ssn3: string;
  dobYear: string;
  dobMon: string;
  dobDay: string;
  ficoScore: string;
  firstName: string;
  middleName: string;
  lastName: string;
  addrLine1: string;
  addrLine2: string;
  addrCity: string;
  addrStateCd: string;
  addrZip: string;
  addrCountryCd: string;
  ph1a: string;
  ph1b: string;
  ph1c: string;
  ph2a: string;
  ph2b: string;
  ph2c: string;
  govtIssuedId: string;
  eftAccountId: string;
  priCardHolderInd: string;
}

const EMPTY_FORM: FormState = {
  activeStatus: '',
  opnYear: '',
  opnMon: '',
  opnDay: '',
  expYear: '',
  expMon: '',
  expDay: '',
  risYear: '',
  risMon: '',
  risDay: '',
  creditLimit: '',
  cashCreditLimit: '',
  currBal: '',
  currCycCredit: '',
  currCycDebit: '',
  groupId: '',
  custId: '',
  ssn1: '',
  ssn2: '',
  ssn3: '',
  dobYear: '',
  dobMon: '',
  dobDay: '',
  ficoScore: '',
  firstName: '',
  middleName: '',
  lastName: '',
  addrLine1: '',
  addrLine2: '',
  addrCity: '',
  addrStateCd: '',
  addrZip: '',
  addrCountryCd: '',
  ph1a: '',
  ph1b: '',
  ph1c: '',
  ph2a: '',
  ph2b: '',
  ph2c: '',
  govtIssuedId: '',
  eftAccountId: '',
  priCardHolderInd: '',
};

function toFormState(a: Account, c: Customer): FormState {
  const [oy, om, od] = splitDate(a.openDate);
  const [ey, em, ed] = splitDate(a.expirationDate);
  const [ry, rm, rd] = splitDate(a.reissueDate);
  const [dy, dm, dd] = splitDate(c.dob);
  const ssn = String(c.ssn).padStart(9, '0');
  const [p1a, p1b, p1c] = splitPhone(c.phoneNum1);
  const [p2a, p2b, p2c] = splitPhone(c.phoneNum2);
  return {
    activeStatus: a.activeStatus,
    opnYear: oy,
    opnMon: om,
    opnDay: od,
    expYear: ey,
    expMon: em,
    expDay: ed,
    risYear: ry,
    risMon: rm,
    risDay: rd,
    creditLimit: formatMoneyDisplay(a.creditLimit),
    cashCreditLimit: formatMoneyDisplay(a.cashCreditLimit),
    currBal: formatMoneyDisplay(a.currBal),
    currCycCredit: formatMoneyDisplay(a.currCycCredit),
    currCycDebit: formatMoneyDisplay(a.currCycDebit),
    groupId: a.groupId,
    custId: String(c.custId).padStart(9, '0'),
    ssn1: ssn.slice(0, 3),
    ssn2: ssn.slice(3, 5),
    ssn3: ssn.slice(5, 9),
    dobYear: dy,
    dobMon: dm,
    dobDay: dd,
    ficoScore: String(c.ficoCreditScore),
    firstName: c.firstName,
    middleName: c.middleName,
    lastName: c.lastName,
    addrLine1: c.addrLine1,
    addrLine2: c.addrLine2,
    addrCity: c.addrLine3,
    addrStateCd: c.addrStateCd,
    addrZip: c.addrZip,
    addrCountryCd: c.addrCountryCd,
    ph1a: p1a,
    ph1b: p1b,
    ph1c: p1c,
    ph2a: p2a,
    ph2b: p2b,
    ph2c: p2c,
    govtIssuedId: c.govtIssuedId,
    eftAccountId: c.eftAccountId,
    priCardHolderInd: c.priCardHolderInd,
  };
}

export function AccountUpdateScreen() {
  const navigate = useNavigate();
  const [acctIdInput, setAcctIdInput] = useState('');
  const [loadedAcctId, setLoadedAcctId] = useState<string | null>(null);
  const [origAccount, setOrigAccount] = useState<Account | null>(null);
  const [origCustomer, setOrigCustomer] = useState<Customer | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [infoMsg, setInfoMsg] = useState('Enter or update id of account to update');
  const [errMsg, setErrMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const setField = <K extends keyof FormState>(key: K, val: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: val }));
  };

  const buildPayloads = (): { account: Account; customer: Customer } => ({
    account: {
      acctId: origAccount!.acctId,
      activeStatus: form.activeStatus.trim().toUpperCase(),
      openDate: `${form.opnYear.trim()}-${form.opnMon.trim()}-${form.opnDay.trim()}`,
      expirationDate: `${form.expYear.trim()}-${form.expMon.trim()}-${form.expDay.trim()}`,
      reissueDate: `${form.risYear.trim()}-${form.risMon.trim()}-${form.risDay.trim()}`,
      creditLimit: formatMoneyDisplay(form.creditLimit.trim()),
      cashCreditLimit: formatMoneyDisplay(form.cashCreditLimit.trim()),
      currBal: formatMoneyDisplay(form.currBal.trim()),
      currCycCredit: formatMoneyDisplay(form.currCycCredit.trim()),
      currCycDebit: formatMoneyDisplay(form.currCycDebit.trim()),
      addrZip: origAccount!.addrZip,
      groupId: form.groupId.trim(),
    },
    customer: {
      custId: origCustomer!.custId,
      firstName: form.firstName.trim(),
      middleName: form.middleName.trim(),
      lastName: form.lastName.trim(),
      addrLine1: form.addrLine1.trim(),
      addrLine2: form.addrLine2.trim(),
      addrLine3: form.addrCity.trim(),
      addrStateCd: form.addrStateCd.trim().toUpperCase(),
      addrCountryCd: form.addrCountryCd.trim().toUpperCase(),
      addrZip: form.addrZip.trim(),
      phoneNum1: joinPhone(form.ph1a, form.ph1b, form.ph1c),
      phoneNum2: joinPhone(form.ph2a, form.ph2b, form.ph2c),
      ssn: Number(`${form.ssn1.trim()}${form.ssn2.trim()}${form.ssn3.trim()}`),
      govtIssuedId: form.govtIssuedId.trim(),
      dob: `${form.dobYear.trim()}-${form.dobMon.trim()}-${form.dobDay.trim()}`,
      eftAccountId: form.eftAccountId.trim(),
      priCardHolderInd: form.priCardHolderInd.trim().toUpperCase(),
      ficoCreditScore: Number(form.ficoScore.trim()),
    },
  });

  const handleProcess = async () => {
    const idTrimmed = acctIdInput.trim();
    const padded = idTrimmed ? padAcctId(idTrimmed) : '';
    if (!origAccount || padded !== loadedAcctId) {
      const vErr = validateAccountIdSearch(idTrimmed);
      if (vErr) {
        setErrMsg(vErr.error);
        return;
      }
      setBusy(true);
      setErrMsg('');
      try {
        const res = await api.getAccount(padded);
        setOrigAccount(res.account);
        setOrigCustomer(res.customer);
        setLoadedAcctId(padded);
        setForm(toFormState(res.account, res.customer));
        setInfoMsg('Details of selected account shown above');
      } catch (err) {
        setOrigAccount(null);
        setOrigCustomer(null);
        setLoadedAcctId(null);
        setErrMsg(err instanceof ApiError ? err.message : 'Error reading account master file');
      } finally {
        setBusy(false);
      }
      return;
    }

    const vErr = validateAccountUpdateForm(form);
    if (vErr) {
      setErrMsg(vErr.error);
      return;
    }
    const { account, customer } = buildPayloads();
    if (
      JSON.stringify(account) === JSON.stringify(origAccount) &&
      JSON.stringify(customer) === JSON.stringify(origCustomer)
    ) {
      setErrMsg('No change detected with respect to values fetched.');
      return;
    }
    setErrMsg('');
    setInfoMsg('Changes validated.Press F5 to save');
  };

  const handleSave = async () => {
    const padded = acctIdInput.trim() ? padAcctId(acctIdInput.trim()) : '';
    if (!origAccount || !origCustomer || !loadedAcctId || padded !== loadedAcctId) {
      setErrMsg('Press ENTER to fetch the entered Account ID before saving.');
      return;
    }
    const vErr = validateAccountUpdateForm(form);
    if (vErr) {
      setErrMsg(vErr.error);
      return;
    }
    setBusy(true);
    setErrMsg('');
    try {
      const { account, customer } = buildPayloads();
      const res = await api.updateAccount(loadedAcctId, account, customer, origAccount, origCustomer);
      setOrigAccount(res.account);
      setOrigCustomer(res.customer);
      setForm(toFormState(res.account, res.customer));
      setInfoMsg(res.message);
    } catch (err) {
      setErrMsg(err instanceof ApiError ? err.message : 'Changes unsuccessful. Please try again');
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = () => {
    if (origAccount && origCustomer) {
      setForm(toFormState(origAccount, origCustomer));
      setErrMsg('');
      setInfoMsg('Update account details presented above.');
    }
  };

  const loaded = Boolean(origAccount);

  return (
    <BmsScreen
      trnName="CAUP"
      pgmName="COACTUPC"
      heading="Update Account"
      infoMsg={infoMsg}
      showInfoMsg
      errMsg={errMsg}
      onSubmit={() => void handleProcess()}
      fkeys={[
        { id: 'ENTER', label: 'ENTER=Process', onClick: () => void handleProcess(), variant: 'primary', disabled: busy },
        { id: 'PF3', label: 'F3=Exit', onClick: () => navigate('/menu') },
        { id: 'PF5', label: 'F5=Save', onClick: () => void handleSave(), variant: 'primary', hidden: !loaded, disabled: busy },
        { id: 'PF12', label: 'F12=Cancel', onClick: handleCancel, hidden: !loaded },
      ]}
    >
      <div className="bms-grid-2">
        <div className="bms-field">
          <label className="bms-label" htmlFor="actup-id">
            Account Number :
          </label>
          <input
            id="actup-id"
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
          <label className="bms-label" htmlFor="actup-status">
            Active Y/N :
          </label>
          <input
            id="actup-status"
            data-testid="ACSTTUS"
            className="bms-input"
            maxLength={1}
            disabled={!loaded}
            value={form.activeStatus}
            onChange={(e) => setField('activeStatus', e.target.value)}
            style={{ width: 48 }}
          />
        </div>

        <div className="bms-field">
          <span className="bms-label">Opened :</span>
          <span className="bms-inline-group">
            <input data-testid="OPNYEAR" className="bms-input" maxLength={4} disabled={!loaded} value={form.opnYear} onChange={(e) => setField('opnYear', e.target.value)} style={{ width: 64 }} />
            <span className="bms-sep">-</span>
            <input data-testid="OPNMON" className="bms-input" maxLength={2} disabled={!loaded} value={form.opnMon} onChange={(e) => setField('opnMon', e.target.value)} style={{ width: 44 }} />
            <span className="bms-sep">-</span>
            <input data-testid="OPNDAY" className="bms-input" maxLength={2} disabled={!loaded} value={form.opnDay} onChange={(e) => setField('opnDay', e.target.value)} style={{ width: 44 }} />
          </span>
        </div>
        <div className="bms-field">
          <label className="bms-label" htmlFor="actup-crdlim">
            Credit Limit :
          </label>
          <input id="actup-crdlim" data-testid="ACRDLIM" className="bms-input" maxLength={15} disabled={!loaded} value={form.creditLimit} onChange={(e) => setField('creditLimit', e.target.value)} style={{ width: 150 }} />
        </div>

        <div className="bms-field">
          <span className="bms-label">Expiry :</span>
          <span className="bms-inline-group">
            <input data-testid="EXPYEAR" className="bms-input" maxLength={4} disabled={!loaded} value={form.expYear} onChange={(e) => setField('expYear', e.target.value)} style={{ width: 64 }} />
            <span className="bms-sep">-</span>
            <input data-testid="EXPMON" className="bms-input" maxLength={2} disabled={!loaded} value={form.expMon} onChange={(e) => setField('expMon', e.target.value)} style={{ width: 44 }} />
            <span className="bms-sep">-</span>
            <input data-testid="EXPDAY" className="bms-input" maxLength={2} disabled={!loaded} value={form.expDay} onChange={(e) => setField('expDay', e.target.value)} style={{ width: 44 }} />
          </span>
        </div>
        <div className="bms-field">
          <label className="bms-label" htmlFor="actup-cshlim">
            Cash Credit Limit :
          </label>
          <input id="actup-cshlim" data-testid="ACSHLIM" className="bms-input" maxLength={15} disabled={!loaded} value={form.cashCreditLimit} onChange={(e) => setField('cashCreditLimit', e.target.value)} style={{ width: 150 }} />
        </div>

        <div className="bms-field">
          <span className="bms-label">Reissue :</span>
          <span className="bms-inline-group">
            <input data-testid="RISYEAR" className="bms-input" maxLength={4} disabled={!loaded} value={form.risYear} onChange={(e) => setField('risYear', e.target.value)} style={{ width: 64 }} />
            <span className="bms-sep">-</span>
            <input data-testid="RISMON" className="bms-input" maxLength={2} disabled={!loaded} value={form.risMon} onChange={(e) => setField('risMon', e.target.value)} style={{ width: 44 }} />
            <span className="bms-sep">-</span>
            <input data-testid="RISDAY" className="bms-input" maxLength={2} disabled={!loaded} value={form.risDay} onChange={(e) => setField('risDay', e.target.value)} style={{ width: 44 }} />
          </span>
        </div>
        <div className="bms-field">
          <label className="bms-label" htmlFor="actup-curbal">
            Current Balance :
          </label>
          <input id="actup-curbal" data-testid="ACURBAL" className="bms-input" maxLength={15} disabled={!loaded} value={form.currBal} onChange={(e) => setField('currBal', e.target.value)} style={{ width: 150 }} />
        </div>

        <div className="bms-field">
          <label className="bms-label" htmlFor="actup-grp">
            Account Group :
          </label>
          <input id="actup-grp" data-testid="AADDGRP" className="bms-input" maxLength={10} disabled={!loaded} value={form.groupId} onChange={(e) => setField('groupId', e.target.value)} style={{ width: 150 }} />
        </div>
        <div className="bms-field">
          <label className="bms-label" htmlFor="actup-cycr">
            Current Cycle Credit :
          </label>
          <input id="actup-cycr" data-testid="ACRCYCR" className="bms-input" maxLength={15} disabled={!loaded} value={form.currCycCredit} onChange={(e) => setField('currCycCredit', e.target.value)} style={{ width: 150 }} />
        </div>

        <div className="bms-field" />
        <div className="bms-field">
          <label className="bms-label" htmlFor="actup-cydb">
            Current Cycle Debit :
          </label>
          <input id="actup-cydb" data-testid="ACRCYDB" className="bms-input" maxLength={15} disabled={!loaded} value={form.currCycDebit} onChange={(e) => setField('currCycDebit', e.target.value)} style={{ width: 150 }} />
        </div>
      </div>

      <hr className="bms-divider" />
      <div className="bms-section-title">Customer Details</div>

      <div className="bms-grid-2">
        <div className="bms-field">
          <span className="bms-label">Customer Id :</span>
          <input data-testid="ACSTNUM" className="bms-input" readOnly value={form.custId} style={{ width: 130 }} />
        </div>
        <div className="bms-field">
          <span className="bms-label">SSN :</span>
          <span className="bms-inline-group">
            <input data-testid="ACTSSN1" className="bms-input" maxLength={3} disabled={!loaded} value={form.ssn1} onChange={(e) => setField('ssn1', e.target.value)} style={{ width: 52 }} />
            <span className="bms-sep">-</span>
            <input data-testid="ACTSSN2" className="bms-input" maxLength={2} disabled={!loaded} value={form.ssn2} onChange={(e) => setField('ssn2', e.target.value)} style={{ width: 44 }} />
            <span className="bms-sep">-</span>
            <input data-testid="ACTSSN3" className="bms-input" maxLength={4} disabled={!loaded} value={form.ssn3} onChange={(e) => setField('ssn3', e.target.value)} style={{ width: 64 }} />
          </span>
        </div>

        <div className="bms-field">
          <span className="bms-label">Date of Birth :</span>
          <span className="bms-inline-group">
            <input data-testid="DOBYEAR" className="bms-input" maxLength={4} disabled={!loaded} value={form.dobYear} onChange={(e) => setField('dobYear', e.target.value)} style={{ width: 64 }} />
            <span className="bms-sep">-</span>
            <input data-testid="DOBMON" className="bms-input" maxLength={2} disabled={!loaded} value={form.dobMon} onChange={(e) => setField('dobMon', e.target.value)} style={{ width: 44 }} />
            <span className="bms-sep">-</span>
            <input data-testid="DOBDAY" className="bms-input" maxLength={2} disabled={!loaded} value={form.dobDay} onChange={(e) => setField('dobDay', e.target.value)} style={{ width: 44 }} />
          </span>
        </div>
        <div className="bms-field">
          <label className="bms-label" htmlFor="actup-fico">
            FICO Score :
          </label>
          <input id="actup-fico" data-testid="ACSTFCO" className="bms-input" maxLength={3} disabled={!loaded} value={form.ficoScore} onChange={(e) => setField('ficoScore', e.target.value)} style={{ width: 70 }} />
        </div>
      </div>

      <div className="bms-grid-3">
        <div className="bms-field-col">
          <span className="bms-label-sm">First Name</span>
          <input data-testid="ACSFNAM" className="bms-input" maxLength={25} disabled={!loaded} value={form.firstName} onChange={(e) => setField('firstName', e.target.value)} />
        </div>
        <div className="bms-field-col">
          <span className="bms-label-sm">Middle Name</span>
          <input data-testid="ACSMNAM" className="bms-input" maxLength={25} disabled={!loaded} value={form.middleName} onChange={(e) => setField('middleName', e.target.value)} />
        </div>
        <div className="bms-field-col">
          <span className="bms-label-sm">Last Name</span>
          <input data-testid="ACSLNAM" className="bms-input" maxLength={25} disabled={!loaded} value={form.lastName} onChange={(e) => setField('lastName', e.target.value)} />
        </div>
      </div>

      <div className="bms-grid-2">
        <div className="bms-field">
          <span className="bms-label">Address 1 :</span>
          <input data-testid="ACSADL1" className="bms-input" maxLength={50} disabled={!loaded} value={form.addrLine1} onChange={(e) => setField('addrLine1', e.target.value)} style={{ flex: 1 }} />
        </div>
        <div className="bms-field">
          <span className="bms-label">State :</span>
          <input data-testid="ACSSTTE" className="bms-input" maxLength={2} disabled={!loaded} value={form.addrStateCd} onChange={(e) => setField('addrStateCd', e.target.value)} style={{ width: 60 }} />
        </div>

        <div className="bms-field">
          <span className="bms-label">Address 2 :</span>
          <input data-testid="ACSADL2" className="bms-input" maxLength={50} disabled={!loaded} value={form.addrLine2} onChange={(e) => setField('addrLine2', e.target.value)} style={{ flex: 1 }} />
        </div>
        <div className="bms-field">
          <span className="bms-label">Zip :</span>
          <input data-testid="ACSZIPC" className="bms-input" maxLength={5} disabled={!loaded} value={form.addrZip} onChange={(e) => setField('addrZip', e.target.value)} style={{ width: 90 }} />
        </div>

        <div className="bms-field">
          <span className="bms-label">City :</span>
          <input data-testid="ACSCITY" className="bms-input" maxLength={50} disabled={!loaded} value={form.addrCity} onChange={(e) => setField('addrCity', e.target.value)} style={{ flex: 1 }} />
        </div>
        <div className="bms-field">
          <span className="bms-label">Country :</span>
          <input data-testid="ACSCTRY" className="bms-input" maxLength={3} disabled={!loaded} value={form.addrCountryCd} onChange={(e) => setField('addrCountryCd', e.target.value)} style={{ width: 70 }} />
        </div>

        <div className="bms-field">
          <span className="bms-label">Phone 1 :</span>
          <span className="bms-inline-group">
            <input data-testid="ACSPH1A" className="bms-input" maxLength={3} disabled={!loaded} value={form.ph1a} onChange={(e) => setField('ph1a', e.target.value)} style={{ width: 52 }} />
            <span className="bms-sep">-</span>
            <input data-testid="ACSPH1B" className="bms-input" maxLength={3} disabled={!loaded} value={form.ph1b} onChange={(e) => setField('ph1b', e.target.value)} style={{ width: 52 }} />
            <span className="bms-sep">-</span>
            <input data-testid="ACSPH1C" className="bms-input" maxLength={4} disabled={!loaded} value={form.ph1c} onChange={(e) => setField('ph1c', e.target.value)} style={{ width: 64 }} />
          </span>
        </div>
        <div className="bms-field">
          <span className="bms-label">Government Issued Id :</span>
          <input data-testid="ACSGOVT" className="bms-input" maxLength={20} disabled={!loaded} value={form.govtIssuedId} onChange={(e) => setField('govtIssuedId', e.target.value)} style={{ width: 170 }} />
        </div>

        <div className="bms-field">
          <span className="bms-label">Phone 2 :</span>
          <span className="bms-inline-group">
            <input data-testid="ACSPH2A" className="bms-input" maxLength={3} disabled={!loaded} value={form.ph2a} onChange={(e) => setField('ph2a', e.target.value)} style={{ width: 52 }} />
            <span className="bms-sep">-</span>
            <input data-testid="ACSPH2B" className="bms-input" maxLength={3} disabled={!loaded} value={form.ph2b} onChange={(e) => setField('ph2b', e.target.value)} style={{ width: 52 }} />
            <span className="bms-sep">-</span>
            <input data-testid="ACSPH2C" className="bms-input" maxLength={4} disabled={!loaded} value={form.ph2c} onChange={(e) => setField('ph2c', e.target.value)} style={{ width: 64 }} />
          </span>
        </div>
        <div className="bms-field">
          <span className="bms-label">EFT Account Id :</span>
          <input data-testid="ACSEFTC" className="bms-input" maxLength={10} disabled={!loaded} value={form.eftAccountId} onChange={(e) => setField('eftAccountId', e.target.value)} style={{ width: 140 }} />
        </div>

        <div className="bms-field">
          <span className="bms-label">Primary Card Holder :</span>
          <input data-testid="ACSPFLG" className="bms-input" maxLength={1} disabled={!loaded} value={form.priCardHolderInd} onChange={(e) => setField('priCardHolderInd', e.target.value)} style={{ width: 48 }} />
        </div>
      </div>
    </BmsScreen>
  );
}
