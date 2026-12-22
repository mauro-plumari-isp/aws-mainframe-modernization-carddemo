export interface ValidationError {
  error: string;
  field: string;
}

/**
 * CSUTLDTC-equivalent calendar date validation for YYYY-MM-DD strings.
 */
export function isValidIsoDate(dateStr: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1900 || year > 2099 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

export function isValidDateParts(yyyy: string, mm: string, dd: string): boolean {
  if (!/^\d{4}$/.test(yyyy) || !/^\d{2}$/.test(mm) || !/^\d{2}$/.test(dd)) return false;
  return isValidIsoDate(`${yyyy}-${mm}-${dd}`);
}

export function padAcctId(acctId: number | string): string {
  return String(acctId).padStart(11, '0');
}

export function formatMoneyDisplay(val: string | number): string {
  const num = Number(val);
  if (Number.isNaN(num)) return String(val);
  return num.toFixed(2);
}

/** COSGN00C sign-on input validation. */
export function validateSignon(userId: string, password: string): ValidationError | null {
  if (!userId.trim()) return { error: 'Please enter User ID ...', field: 'USERID' };
  if (!password.trim()) return { error: 'Please enter Password ...', field: 'PASSWD' };
  return null;
}

/** COMEN01C / COADM01C option validation. */
export function validateMenuOption(optionRaw: string, validNums: number[]): ValidationError | null {
  const trimmed = optionRaw.trim();
  if (!trimmed || !/^\d+$/.test(trimmed)) {
    return { error: 'Please enter a valid option number...', field: 'OPTION' };
  }
  const num = Number(trimmed);
  if (!validNums.includes(num)) {
    return { error: 'Please enter a valid option number...', field: 'OPTION' };
  }
  return null;
}

/** COACTVWC / COACTUPC account search validation. */
export function validateAccountIdSearch(acctIdRaw: string): ValidationError | null {
  const trimmed = acctIdRaw.trim();
  if (!trimmed) {
    return { error: 'Account number not provided', field: 'ACCTSID' };
  }
  if (!/^\d{1,11}$/.test(trimmed) || Number(trimmed) === 0) {
    return { error: 'Account Filter must  be a non-zero 11 digit number', field: 'ACCTSID' };
  }
  return null;
}

export interface AccountUpdateFormFields {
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
  addrStateCd: string;
  addrZip: string;
  addrCountryCd: string;
  ph1a: string;
  ph1b: string;
  ph1c: string;
  ph2a: string;
  ph2b: string;
  ph2c: string;
  priCardHolderInd: string;
}

const SIGNED_AMOUNT_RE = /^[+-]?\d{1,10}(\.\d{1,2})?$/;
const ALPHA_SPACE_RE = /^[A-Za-z ]+$/;

/** COACTUPC 1200-EDIT-MAP-INPUTS client-side validation. */
export function validateAccountUpdateForm(f: AccountUpdateFormFields): ValidationError | null {
  const status = f.activeStatus.trim().toUpperCase();
  if (status !== 'Y' && status !== 'N') {
    return { error: 'Account Active Status must be Y or N', field: 'ACSTTUS' };
  }
  if (!isValidDateParts(f.opnYear.trim(), f.opnMon.trim(), f.opnDay.trim())) {
    return { error: 'Open Date is not a valid date', field: 'OPNYEAR' };
  }
  if (!isValidDateParts(f.expYear.trim(), f.expMon.trim(), f.expDay.trim())) {
    return { error: 'Expiry Date is not a valid date', field: 'EXPYEAR' };
  }
  if (!isValidDateParts(f.risYear.trim(), f.risMon.trim(), f.risDay.trim())) {
    return { error: 'Reissue Date is not a valid date', field: 'RISYEAR' };
  }
  if (!SIGNED_AMOUNT_RE.test(f.creditLimit.trim())) {
    return { error: 'Credit Limit is not valid', field: 'ACRDLIM' };
  }
  if (!SIGNED_AMOUNT_RE.test(f.cashCreditLimit.trim())) {
    return { error: 'Cash Credit Limit is not valid', field: 'ACSHLIM' };
  }
  if (!SIGNED_AMOUNT_RE.test(f.currBal.trim())) {
    return { error: 'Current Balance is not valid', field: 'ACURBAL' };
  }
  if (!SIGNED_AMOUNT_RE.test(f.currCycCredit.trim())) {
    return { error: 'Current Cycle Credit is not valid', field: 'ACRCYCR' };
  }
  if (!SIGNED_AMOUNT_RE.test(f.currCycDebit.trim())) {
    return { error: 'Current Cycle Debit is not valid', field: 'ACRCYDB' };
  }
  if (!/^\d{3}$/.test(f.ssn1.trim()) || !/^\d{2}$/.test(f.ssn2.trim()) || !/^\d{4}$/.test(f.ssn3.trim())) {
    return { error: 'SSN must be a valid 9 digit number', field: 'ACTSSN1' };
  }
  if (!isValidDateParts(f.dobYear.trim(), f.dobMon.trim(), f.dobDay.trim())) {
    return { error: 'Date of Birth is not a valid date', field: 'DOBYEAR' };
  }
  const fico = Number(f.ficoScore.trim());
  if (!/^\d{3}$/.test(f.ficoScore.trim()) || fico < 300 || fico > 850) {
    return { error: 'FICO Score should be between 300 and 850', field: 'ACSTFCO' };
  }
  if (!f.firstName.trim() || !ALPHA_SPACE_RE.test(f.firstName.trim())) {
    return { error: 'First Name must contain only alphabets and spaces', field: 'ACSFNAM' };
  }
  if (f.middleName.trim() && !ALPHA_SPACE_RE.test(f.middleName.trim())) {
    return { error: 'Middle Name must contain only alphabets and spaces', field: 'ACSMNAM' };
  }
  if (!f.lastName.trim() || !ALPHA_SPACE_RE.test(f.lastName.trim())) {
    return { error: 'Last Name must contain only alphabets and spaces', field: 'ACSLNAM' };
  }
  if (!f.addrLine1.trim()) {
    return { error: 'Address Line 1 cannot be empty', field: 'ACSADL1' };
  }
  if (!/^[A-Za-z]{2}$/.test(f.addrStateCd.trim())) {
    return { error: 'State code must be 2 alphabetic characters', field: 'ACSSTTE' };
  }
  if (!/^\d{5}$/.test(f.addrZip.trim())) {
    return { error: 'Zip code must be a 5 digit number', field: 'ACSZIPC' };
  }
  if (!/^[A-Za-z]{3}$/.test(f.addrCountryCd.trim())) {
    return { error: 'Country code must be 3 alphabetic characters', field: 'ACSCTRY' };
  }
  const hasPh1 = Boolean(f.ph1a.trim() || f.ph1b.trim() || f.ph1c.trim());
  if (hasPh1 && (!/^\d{3}$/.test(f.ph1a.trim()) || !/^\d{3}$/.test(f.ph1b.trim()) || !/^\d{4}$/.test(f.ph1c.trim()))) {
    return { error: 'Phone 1 must be in format (999)999-9999', field: 'ACSPH1A' };
  }
  const hasPh2 = Boolean(f.ph2a.trim() || f.ph2b.trim() || f.ph2c.trim());
  if (hasPh2 && (!/^\d{3}$/.test(f.ph2a.trim()) || !/^\d{3}$/.test(f.ph2b.trim()) || !/^\d{4}$/.test(f.ph2c.trim()))) {
    return { error: 'Phone 2 must be in format (999)999-9999', field: 'ACSPH2A' };
  }
  const pri = f.priCardHolderInd.trim().toUpperCase();
  if (pri !== 'Y' && pri !== 'N') {
    return { error: 'Primary Card Holder Indicator must be Y or N', field: 'ACSPFLG' };
  }
  return null;
}

/** COCRDLIC optional search filter validation. */
export function validateCardListFilters(acctIdRaw: string, cardNumRaw: string): ValidationError | null {
  const acct = acctIdRaw.trim();
  const card = cardNumRaw.trim();
  if (acct && (!/^\d{11}$/.test(acct) || Number(acct) === 0)) {
    return { error: 'ACCOUNT FILTER,IF SUPPLIED MUST BE A 11 DIGIT NUMBER', field: 'ACCTSID' };
  }
  if (card && !/^\d{16}$/.test(card)) {
    return { error: 'CARD ID FILTER,IF SUPPLIED MUST BE A 16 DIGIT NUMBER', field: 'CARDSID' };
  }
  return null;
}

/** COCRDSLC / COCRDUPC search key validation. */
export function validateCardLookup(acctIdRaw: string, cardNumRaw: string): ValidationError | null {
  const acct = acctIdRaw.trim();
  const card = cardNumRaw.trim();
  if (!acct && !card) {
    return { error: 'No input received', field: 'ACCTSID' };
  }
  if (acct && (!/^\d{1,11}$/.test(acct) || Number(acct) === 0)) {
    return { error: 'Account number must be a non zero 11 digit number', field: 'ACCTSID' };
  }
  if (!card) {
    return { error: 'Card number not provided', field: 'CARDSID' };
  }
  if (!/^\d{16}$/.test(card)) {
    return { error: 'Card number if supplied must be a 16 digit number', field: 'CARDSID' };
  }
  return null;
}

/** COCRDUPC card detail edit validation. */
export function validateCardUpdate(
  embossedName: string,
  activeStatus: string,
  expMonRaw: string,
  expYearRaw: string,
): ValidationError | null {
  const name = embossedName.trim();
  if (!name) {
    return { error: 'Card name not provided', field: 'CRDNAME' };
  }
  if (!ALPHA_SPACE_RE.test(name)) {
    return { error: 'Card name can only contain alphabets and spaces', field: 'CRDNAME' };
  }
  const st = activeStatus.trim().toUpperCase();
  if (st !== 'Y' && st !== 'N') {
    return { error: 'Card Active Status must be Y or N', field: 'CRDSTCD' };
  }
  const mon = Number(expMonRaw.trim());
  if (!/^\d{1,2}$/.test(expMonRaw.trim()) || mon < 1 || mon > 12) {
    return { error: 'Card expiry month must be between 1 and 12', field: 'EXPMON' };
  }
  const yr = Number(expYearRaw.trim());
  if (!/^\d{4}$/.test(expYearRaw.trim()) || yr < 1950 || yr > 2099) {
    return { error: 'Invalid card expiry year', field: 'EXPYEAR' };
  }
  return null;
}

/** COTRN00C transaction list filter validation. */
export function validateTranListFilter(tranIdRaw: string): ValidationError | null {
  const trimmed = tranIdRaw.trim();
  if (trimmed && !/^\d+$/.test(trimmed)) {
    return { error: 'Tran ID must be Numeric ...', field: 'TRNIDIN' };
  }
  return null;
}

/** COTRN01C transaction view search validation. */
export function validateTranIdSearch(tranIdRaw: string): ValidationError | null {
  if (!tranIdRaw.trim()) {
    return { error: 'Tran ID can NOT be empty...', field: 'TRNIDIN' };
  }
  return null;
}

export interface TransactionAddFields {
  acctId: string;
  cardNum: string;
  typeCd: string;
  catCd: string;
  source: string;
  desc: string;
  amt: string;
  origDate: string;
  procDate: string;
  merchantId: string;
  merchantName: string;
  merchantCity: string;
  merchantZip: string;
  confirm: string;
}

/** COTRN02C transaction add validation. */
export function validateTransactionAdd(f: TransactionAddFields): ValidationError | null {
  const acct = f.acctId.trim();
  const card = f.cardNum.trim();
  if (!acct && !card) {
    return { error: 'Account or Card Number must be entered...', field: 'ACTIDIN' };
  }
  if (acct && !/^\d+$/.test(acct)) {
    return { error: 'Account ID must be Numeric...', field: 'ACTIDIN' };
  }
  if (card && !/^\d+$/.test(card)) {
    return { error: 'Card Number must be Numeric...', field: 'CARDNIN' };
  }
  if (!f.typeCd.trim()) return { error: 'Type CD can NOT be empty...', field: 'TTYPCD' };
  if (!/^\d+$/.test(f.typeCd.trim())) return { error: 'Type CD must be Numeric...', field: 'TTYPCD' };
  if (!f.catCd.trim()) return { error: 'Category CD can NOT be empty...', field: 'TCATCD' };
  if (!/^\d+$/.test(f.catCd.trim())) return { error: 'Category CD must be Numeric...', field: 'TCATCD' };
  if (!f.source.trim()) return { error: 'Source can NOT be empty...', field: 'TRNSRC' };
  if (!f.desc.trim()) return { error: 'Description can NOT be empty...', field: 'TDESC' };
  if (!f.amt.trim()) return { error: 'Amount can NOT be empty...', field: 'TRNAMT' };
  if (!/^[+-]?\d{1,9}\.\d{2}$/.test(f.amt.trim())) {
    return { error: 'Amount should be in format -99999999.99', field: 'TRNAMT' };
  }
  if (!f.origDate.trim()) return { error: 'Orig Date can NOT be empty...', field: 'TORIGDT' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.origDate.trim())) {
    return { error: 'Orig Date should be in format YYYY-MM-DD', field: 'TORIGDT' };
  }
  if (!isValidIsoDate(f.origDate.trim())) {
    return { error: 'Orig Date - Not a valid date...', field: 'TORIGDT' };
  }
  if (!f.procDate.trim()) return { error: 'Proc Date can NOT be empty...', field: 'TPROCDT' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.procDate.trim())) {
    return { error: 'Proc Date should be in format YYYY-MM-DD', field: 'TPROCDT' };
  }
  if (!isValidIsoDate(f.procDate.trim())) {
    return { error: 'Proc Date - Not a valid date...', field: 'TPROCDT' };
  }
  if (!f.merchantId.trim()) return { error: 'Merchant ID can NOT be empty...', field: 'MID' };
  if (!/^\d+$/.test(f.merchantId.trim())) return { error: 'Merchant ID must be Numeric...', field: 'MID' };
  if (!f.merchantName.trim()) return { error: 'Merchant Name can NOT be empty...', field: 'MNAME' };
  if (!f.merchantCity.trim()) return { error: 'Merchant City can NOT be empty...', field: 'MCITY' };
  if (!f.merchantZip.trim()) return { error: 'Merchant Zip can NOT be empty...', field: 'MZIP' };

  const conf = f.confirm.trim().toUpperCase();
  if (!conf) return { error: 'Confirm to add this transaction...', field: 'CONFIRM' };
  if (conf !== 'Y' && conf !== 'N') {
    return { error: 'Invalid value. Valid values are (Y/N)...', field: 'CONFIRM' };
  }
  if (conf === 'N') {
    return { error: 'Confirm to add this transaction...', field: 'CONFIRM' };
  }
  return null;
}

/** COBIL00C bill payment validation. */
export function validateBillPaymentLookup(acctIdRaw: string): ValidationError | null {
  if (!acctIdRaw.trim()) {
    return { error: 'Acct ID can NOT be empty...', field: 'ACTIDIN' };
  }
  return null;
}

export function validateBillPaymentConfirm(confirmRaw: string): ValidationError | null {
  const conf = confirmRaw.trim().toUpperCase();
  if (!conf) return { error: 'Confirm to make a bill payment...', field: 'CONFIRM' };
  if (conf !== 'Y' && conf !== 'N') {
    return { error: 'Invalid value. Valid values are (Y/N)...', field: 'CONFIRM' };
  }
  if (conf === 'N') return { error: 'Confirm to make a bill payment...', field: 'CONFIRM' };
  return null;
}

export interface ReportFormFields {
  monthly: string;
  yearly: string;
  custom: string;
  sdtMm: string;
  sdtDd: string;
  sdtYyyy: string;
  edtMm: string;
  edtDd: string;
  edtYyyy: string;
  confirm: string;
}

/** CORPT00C report submission validation. */
export function validateReportForm(
  f: ReportFormFields,
): { error: ValidationError } | { reportType: 'monthly' | 'yearly' | 'custom'; startDate?: string; endDate?: string } {
  const selected: Array<'monthly' | 'yearly' | 'custom'> = [];
  if (f.monthly.trim()) selected.push('monthly');
  if (f.yearly.trim()) selected.push('yearly');
  if (f.custom.trim()) selected.push('custom');

  if (selected.length === 0) {
    return { error: { error: 'Select a report type to print report...', field: 'MONTHLY' } };
  }
  if (selected.length > 1) {
    return { error: { error: 'Select only one report type...', field: 'MONTHLY' } };
  }
  const reportType = selected[0];
  let startDate: string | undefined;
  let endDate: string | undefined;

  if (reportType === 'custom') {
    const sm = f.sdtMm.trim();
    const sd = f.sdtDd.trim();
    const sy = f.sdtYyyy.trim();
    const em = f.edtMm.trim();
    const ed = f.edtDd.trim();
    const ey = f.edtYyyy.trim();

    if (!sm) return { error: { error: 'Start Date - Month can NOT be empty...', field: 'SDTMM' } };
    if (!sd) return { error: { error: 'Start Date - Day can NOT be empty...', field: 'SDTDD' } };
    if (!sy) return { error: { error: 'Start Date - Year can NOT be empty...', field: 'SDTYYYY' } };
    if (!em) return { error: { error: 'End Date - Month can NOT be empty...', field: 'EDTMM' } };
    if (!ed) return { error: { error: 'End Date - Day can NOT be empty...', field: 'EDTDD' } };
    if (!ey) return { error: { error: 'End Date - Year can NOT be empty...', field: 'EDTYYYY' } };

    if (!/^\d{1,2}$/.test(sm) || Number(sm) < 1 || Number(sm) > 12) {
      return { error: { error: 'Start Date - Not a valid Month...', field: 'SDTMM' } };
    }
    if (!/^\d{1,2}$/.test(sd) || Number(sd) < 1 || Number(sd) > 31) {
      return { error: { error: 'Start Date - Not a valid Day...', field: 'SDTDD' } };
    }
    if (!/^\d{4}$/.test(sy)) {
      return { error: { error: 'Start Date - Not a valid Year...', field: 'SDTYYYY' } };
    }
    if (!/^\d{1,2}$/.test(em) || Number(em) < 1 || Number(em) > 12) {
      return { error: { error: 'End Date - Not a valid Month...', field: 'EDTMM' } };
    }
    if (!/^\d{1,2}$/.test(ed) || Number(ed) < 1 || Number(ed) > 31) {
      return { error: { error: 'End Date - Not a valid Day...', field: 'EDTDD' } };
    }
    if (!/^\d{4}$/.test(ey)) {
      return { error: { error: 'End Date - Not a valid Year...', field: 'EDTYYYY' } };
    }

    const sIso = `${sy}-${sm.padStart(2, '0')}-${sd.padStart(2, '0')}`;
    const eIso = `${ey}-${em.padStart(2, '0')}-${ed.padStart(2, '0')}`;
    if (!isValidIsoDate(sIso)) {
      return { error: { error: 'Start Date - Not a valid date...', field: 'SDTMM' } };
    }
    if (!isValidIsoDate(eIso)) {
      return { error: { error: 'End Date - Not a valid date...', field: 'EDTMM' } };
    }
    startDate = sIso;
    endDate = eIso;
  }

  const conf = f.confirm.trim().toUpperCase();
  if (!conf || conf === 'N') {
    return { error: { error: 'Confirm to print this report...', field: 'CONFIRM' } };
  }
  if (conf !== 'Y') {
    return { error: { error: 'Invalid value. Valid values are (Y/N)...', field: 'CONFIRM' } };
  }

  return { reportType, startDate, endDate };
}

/** COUSR01C user add validation. */
export function validateUserAdd(
  firstName: string,
  lastName: string,
  userId: string,
  password: string,
  userType: string,
): ValidationError | null {
  if (!firstName.trim()) return { error: 'First Name can NOT be empty...', field: 'FNAME' };
  if (!lastName.trim()) return { error: 'Last Name can NOT be empty...', field: 'LNAME' };
  if (!userId.trim()) return { error: 'User ID can NOT be empty...', field: 'USERID' };
  if (!password.trim()) return { error: 'Password can NOT be empty...', field: 'PASSWD' };
  if (!userType.trim()) return { error: 'User Type can NOT be empty...', field: 'USRTYPE' };
  const ut = userType.trim().toUpperCase();
  if (ut !== 'A' && ut !== 'U') {
    return { error: 'User Type must be A or U...', field: 'USRTYPE' };
  }
  return null;
}

/** COUSR02C user update validation (password optional because API never returns passwordHash). */
export function validateUserUpdate(
  userId: string,
  firstName: string,
  lastName: string,
  userType: string,
): ValidationError | null {
  if (!userId.trim()) return { error: 'User ID can NOT be empty...', field: 'USRIDIN' };
  if (!firstName.trim()) return { error: 'First Name can NOT be empty...', field: 'FNAME' };
  if (!lastName.trim()) return { error: 'Last Name can NOT be empty...', field: 'LNAME' };
  if (!userType.trim()) return { error: 'User Type can NOT be empty...', field: 'USRTYPE' };
  const ut = userType.trim().toUpperCase();
  if (ut !== 'A' && ut !== 'U') {
    return { error: 'User Type must be A or U...', field: 'USRTYPE' };
  }
  return null;
}
