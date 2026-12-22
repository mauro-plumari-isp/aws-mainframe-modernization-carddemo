export interface ValidationResult {
  valid: boolean;
  message?: string;
  field?: string;
}

export const US_STATE_CODES = new Set([
  'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA',
  'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD',
  'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ',
  'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC',
  'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY',
  'DC', 'AS', 'GU', 'MP', 'PR', 'VI',
]);

/** CSLKPCDY VALID-US-STATE-ZIP-CD2-COMBO: state code + first two zip digits. */
export const US_STATE_ZIP2_COMBOS = new Set([
  'AA34', 'AE90', 'AE91', 'AE92', 'AE93', 'AE94', 'AE95', 'AE96', 'AE97', 'AE98', 'AK99', 'AL35',
  'AL36', 'AP96', 'AR71', 'AR72', 'AS96', 'AZ85', 'AZ86', 'CA90', 'CA91', 'CA92', 'CA93', 'CA94',
  'CA95', 'CA96', 'CO80', 'CO81', 'CT60', 'CT61', 'CT62', 'CT63', 'CT64', 'CT65', 'CT66', 'CT67',
  'CT68', 'CT69', 'DC20', 'DC56', 'DC88', 'DE19', 'FL32', 'FL33', 'FL34', 'FM96', 'GA30', 'GA31',
  'GA39', 'GU96', 'HI96', 'IA50', 'IA51', 'IA52', 'ID83', 'IL60', 'IL61', 'IL62', 'IN46', 'IN47',
  'KS66', 'KS67', 'KY40', 'KY41', 'KY42', 'LA70', 'LA71', 'MA10', 'MA11', 'MA12', 'MA13', 'MA14',
  'MA15', 'MA16', 'MA17', 'MA18', 'MA19', 'MA20', 'MA21', 'MA22', 'MA23', 'MA24', 'MA25', 'MA26',
  'MA27', 'MA55', 'MD20', 'MD21', 'ME39', 'ME40', 'ME41', 'ME42', 'ME43', 'ME44', 'ME45', 'ME46',
  'ME47', 'ME48', 'ME49', 'MH96', 'MI48', 'MI49', 'MN55', 'MN56', 'MO63', 'MO64', 'MO65', 'MO72',
  'MP96', 'MS38', 'MS39', 'MT59', 'NC27', 'NC28', 'ND58', 'NE68', 'NE69', 'NH30', 'NH31', 'NH32',
  'NH33', 'NH34', 'NH35', 'NH36', 'NH37', 'NH38', 'NJ70', 'NJ71', 'NJ72', 'NJ73', 'NJ74', 'NJ75',
  'NJ76', 'NJ77', 'NJ78', 'NJ79', 'NJ80', 'NJ81', 'NJ82', 'NJ83', 'NJ84', 'NJ85', 'NJ86', 'NJ87',
  'NJ88', 'NJ89', 'NM87', 'NM88', 'NV88', 'NV89', 'NY50', 'NY54', 'NY63', 'NY10', 'NY11', 'NY12',
  'NY13', 'NY14', 'OH43', 'OH44', 'OH45', 'OK73', 'OK74', 'OR97', 'PA15', 'PA16', 'PA17', 'PA18',
  'PA19', 'PR60', 'PR61', 'PR62', 'PR63', 'PR64', 'PR65', 'PR66', 'PR67', 'PR68', 'PR69', 'PR70',
  'PR71', 'PR72', 'PR73', 'PR74', 'PR75', 'PR76', 'PR77', 'PR78', 'PR79', 'PR90', 'PR91', 'PR92',
  'PR93', 'PR94', 'PR95', 'PR96', 'PR97', 'PR98', 'PW96', 'RI28', 'RI29', 'SC29', 'SD57', 'TN37',
  'TN38', 'TX73', 'TX75', 'TX76', 'TX77', 'TX78', 'TX79', 'TX88', 'UT84', 'VA20', 'VA22', 'VA23',
  'VA24', 'VI80', 'VI82', 'VI83', 'VI84', 'VI85', 'VT50', 'VT51', 'VT52', 'VT53', 'VT54', 'VT56',
  'VT57', 'VT58', 'VT59', 'WA98', 'WA99', 'WI53', 'WI54', 'WV24', 'WV25', 'WV26', 'WY82', 'WY83',
]);

export function ok(): ValidationResult {
  return { valid: true };
}

export function fail(message: string, field?: string): ValidationResult {
  return { valid: false, message, field };
}

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [yStr, mStr, dStr] = value.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (y < 1900 || y > 2099 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function isValidYMD(year: string, month: string, day: string): boolean {
  if (!/^\d{4}$/.test(year) || !/^\d{1,2}$/.test(month) || !/^\d{1,2}$/.test(day)) {
    return false;
  }
  const iso = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  return isValidIsoDate(iso);
}

export function isSignedCurrency9V2(value: string): boolean {
  return /^[+-]?\d{1,9}(\.\d{1,2})?$/.test(value.trim());
}

export function isAlphaSpaces(value: string): boolean {
  return /^[A-Za-z ]+$/.test(value.trim());
}

export function isValidPhone(value: string): boolean {
  const m = value.trim().match(/^\((\d{3})\)(\d{3})-(\d{4})$/);
  if (!m) return false;
  const [, area, prefix] = m;
  if (area === '000' || prefix === '000') return false;
  return true;
}

export function isValidSsn(ssn: string): boolean {
  const digits = ssn.replace(/-/g, '').trim();
  if (!/^\d{9}$/.test(digits)) return false;
  const part1 = Number(digits.slice(0, 3));
  const part2 = Number(digits.slice(3, 5));
  const part3 = Number(digits.slice(5, 9));
  if (part1 === 0 || part1 === 666 || (part1 >= 900 && part1 <= 999)) return false;
  if (part2 === 0 || part3 === 0) return false;
  return true;
}

export function formatSsnDisplay(ssn: string): string {
  const d = ssn.replace(/\D/g, '');
  if (d.length !== 9) return ssn;
  return `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5, 9)}`;
}

/** Format a signed decimal amount as COBOL PIC -9(8).99 (`[+-]\d{8}\.\d{2}`) for TransactionController.add. */
export function formatCobolTranAmount(raw: string): string {
  const trimmed = raw.trim();
  const m = trimmed.match(/^([+-]?)(\d{1,8})\.(\d{2})$/);
  if (!m) return trimmed;
  const sign = m[1] === '-' ? '-' : '+';
  const intPart = m[2].padStart(8, '0');
  return `${sign}${intPart}.${m[3]}`;
}

// COSGN00C
export function validateSignon(userId: string, password: string): ValidationResult {
  if (!userId.trim()) return fail('Please enter User ID ...', 'userId');
  if (!password.trim()) return fail('Please enter Password ...', 'password');
  return ok();
}

// Account ID filter (COACTVWC, COACTUPC, COCRDLIC, COCRDSLC, COCRDUPC)
export function validateAccountId(acctId: string, required = true): ValidationResult {
  const trimmed = acctId.trim();
  if (!trimmed) {
    return required ? fail('Account number not provided', 'acctId') : ok();
  }
  if (!/^\d{11}$/.test(trimmed) || trimmed === '00000000000') {
    return fail('ACCOUNT FILTER,IF SUPPLIED MUST BE A 11 DIGIT NUMBER', 'acctId');
  }
  return ok();
}

// Card Number filter (COCRDLIC, COCRDSLC, COCRDUPC)
export function validateCardNumber(cardNum: string, required = true): ValidationResult {
  const trimmed = cardNum.trim();
  if (!trimmed) {
    return required ? fail('Card number not provided', 'cardNum') : ok();
  }
  if (!/^\d{16}$/.test(trimmed) || trimmed === '0000000000000000') {
    return fail('CARD ID FILTER,IF SUPPLIED MUST BE A 16 DIGIT NUMBER', 'cardNum');
  }
  return ok();
}

// COACTUPC
export interface AccountFormValues {
  activeStatus: string;
  currBal: string;
  creditLimit: string;
  cashCreditLimit: string;
  openDate: string;
  expirationDate: string;
  reissueDate: string;
  currCycCredit: string;
  currCycDebit: string;
  groupId: string;
  firstName: string;
  middleName: string;
  lastName: string;
  addrLine1: string;
  addrLine2: string;
  addrLine3: string;
  addrStateCd: string;
  addrCountryCd: string;
  addrZip: string;
  phoneNum1: string;
  phoneNum2: string;
  ssn: string;
  govtIssuedId: string;
  dob: string;
  eftAccountId: string;
  priCardHolderInd: string;
  ficoCreditScore: string;
}

export function validateAccountUpdate(form: AccountFormValues): ValidationResult {
  const status = form.activeStatus.trim().toUpperCase();
  if (status !== 'Y' && status !== 'N') {
    return fail('Account Status must be Y or N', 'activeStatus');
  }
  if (!isSignedCurrency9V2(form.creditLimit)) {
    return fail('Credit Limit must be a valid signed amount (9.2)', 'creditLimit');
  }
  if (!isSignedCurrency9V2(form.cashCreditLimit)) {
    return fail('Cash Credit Limit must be a valid signed amount (9.2)', 'cashCreditLimit');
  }
  if (!isSignedCurrency9V2(form.currBal)) {
    return fail('Current Balance must be a valid signed amount (9.2)', 'currBal');
  }
  if (!isSignedCurrency9V2(form.currCycCredit)) {
    return fail('Current Cycle Credit must be a valid signed amount (9.2)', 'currCycCredit');
  }
  if (!isSignedCurrency9V2(form.currCycDebit)) {
    return fail('Current Cycle Debit must be a valid signed amount (9.2)', 'currCycDebit');
  }
  if (!isValidIsoDate(form.openDate.trim())) {
    return fail('Open Date is not a valid date (YYYY-MM-DD)', 'openDate');
  }
  if (!isValidIsoDate(form.expirationDate.trim())) {
    return fail('Expiry Date is not a valid date (YYYY-MM-DD)', 'expirationDate');
  }
  if (!isValidIsoDate(form.reissueDate.trim())) {
    return fail('Reissue Date is not a valid date (YYYY-MM-DD)', 'reissueDate');
  }
  if (!form.firstName.trim() || !isAlphaSpaces(form.firstName)) {
    return fail('First Name must contain only alphabets and spaces', 'firstName');
  }
  if (form.middleName.trim() && !isAlphaSpaces(form.middleName)) {
    return fail('Middle Name must contain only alphabets and spaces', 'middleName');
  }
  if (!form.lastName.trim() || !isAlphaSpaces(form.lastName)) {
    return fail('Last Name must contain only alphabets and spaces', 'lastName');
  }
  if (!isValidSsn(form.ssn)) {
    return fail('SSN is invalid (part 1 cannot be 000, 666, or 900-999)', 'ssn');
  }
  if (!isValidIsoDate(form.dob.trim())) {
    return fail('Date of Birth is not a valid date (YYYY-MM-DD)', 'dob');
  }
  const fico = Number(form.ficoCreditScore.trim());
  if (!/^\d{3}$/.test(form.ficoCreditScore.trim()) || fico < 300 || fico > 850) {
    return fail('FICO Score should be between 300 and 850', 'ficoCreditScore');
  }
  if (!form.addrLine1.trim()) {
    return fail('Address Line 1 cannot be empty', 'addrLine1');
  }
  const state = form.addrStateCd.trim().toUpperCase();
  if (!US_STATE_CODES.has(state)) {
    return fail('Invalid US State Code', 'addrStateCd');
  }
  if (!/^\d{5}$/.test(form.addrZip.trim())) {
    return fail('Zip code must be a 5 digit number', 'addrZip');
  }
  if (!US_STATE_ZIP2_COMBOS.has(state + form.addrZip.trim().slice(0, 2))) {
    return fail('Invalid zip code for state', 'addrZip');
  }
  if (!isValidPhone(form.phoneNum1)) {
    return fail('Phone 1 must be in format (999)999-9999', 'phoneNum1');
  }
  if (form.phoneNum2.trim() && !isValidPhone(form.phoneNum2)) {
    return fail('Phone 2 must be in format (999)999-9999', 'phoneNum2');
  }
  const pri = form.priCardHolderInd.trim().toUpperCase();
  if (pri !== 'Y' && pri !== 'N') {
    return fail('Primary Card Holder must be Y or N', 'priCardHolderInd');
  }
  return ok();
}

// COCRDUPC
export interface CardUpdateValues {
  embossedName: string;
  activeStatus: string;
  expiryMonth: string;
  expiryYear: string;
}

export function validateCardUpdate(values: CardUpdateValues): ValidationResult {
  const name = values.embossedName.trim();
  if (!name || !isAlphaSpaces(name)) {
    return fail('Card name can only contain alphabets and spaces', 'embossedName');
  }
  const status = values.activeStatus.trim().toUpperCase();
  if (status !== 'Y' && status !== 'N') {
    return fail('Card Active Status must be Y or N', 'activeStatus');
  }
  if (!/^\d{1,2}$/.test(values.expiryMonth.trim())) {
    return fail('Card expiry month must be between 1 and 12', 'expiryMonth');
  }
  const month = Number(values.expiryMonth.trim());
  if (month < 1 || month > 12) {
    return fail('Card expiry month must be between 1 and 12', 'expiryMonth');
  }
  if (!/^\d{4}$/.test(values.expiryYear.trim())) {
    return fail('Invalid card expiry year', 'expiryYear');
  }
  const year = Number(values.expiryYear.trim());
  if (year < 1950 || year > 2099) {
    return fail('Invalid card expiry year', 'expiryYear');
  }
  return ok();
}

// COTRN02C
export interface TransactionAddValues {
  acctId: string;
  cardNum: string;
  typeCd: string;
  catCd: string;
  source: string;
  description: string;
  amount: string;
  origDate: string;
  procDate: string;
  merchantId: string;
  merchantName: string;
  merchantCity: string;
  merchantZip: string;
  confirm: string;
}

export function validateTransactionAdd(values: TransactionAddValues): ValidationResult {
  const acct = values.acctId.trim();
  const card = values.cardNum.trim();
  if (!acct && !card) {
    return fail('Account or Card Number must be entered...', 'acctId');
  }
  if (acct && !/^\d+$/.test(acct)) {
    return fail('Account ID must be Numeric...', 'acctId');
  }
  if (card && !/^\d+$/.test(card)) {
    return fail('Card Number must be Numeric...', 'cardNum');
  }
  if (!values.typeCd.trim()) {
    return fail('Type CD can NOT be empty...', 'typeCd');
  }
  if (!/^\d+$/.test(values.typeCd.trim())) {
    return fail('Type CD must be Numeric...', 'typeCd');
  }
  if (!values.catCd.trim()) {
    return fail('Category CD can NOT be empty...', 'catCd');
  }
  if (!/^\d+$/.test(values.catCd.trim())) {
    return fail('Category CD must be Numeric...', 'catCd');
  }
  if (!values.source.trim()) {
    return fail('Source can NOT be empty...', 'source');
  }
  if (!values.description.trim()) {
    return fail('Description can NOT be empty...', 'description');
  }
  if (!values.amount.trim()) {
    return fail('Amount can NOT be empty...', 'amount');
  }
  if (!/^[+-]?\d{1,8}\.\d{2}$/.test(values.amount.trim())) {
    return fail('Amount should be in format -99999999.99', 'amount');
  }
  if (!values.origDate.trim()) {
    return fail('Orig Date can NOT be empty...', 'origDate');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(values.origDate.trim())) {
    return fail('Orig Date should be in format YYYY-MM-DD', 'origDate');
  }
  if (!isValidIsoDate(values.origDate.trim())) {
    return fail('Orig Date - Not a valid date...', 'origDate');
  }
  if (!values.procDate.trim()) {
    return fail('Proc Date can NOT be empty...', 'procDate');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(values.procDate.trim())) {
    return fail('Proc Date should be in format YYYY-MM-DD', 'procDate');
  }
  if (!isValidIsoDate(values.procDate.trim())) {
    return fail('Proc Date - Not a valid date...', 'procDate');
  }
  if (!values.merchantId.trim()) {
    return fail('Merchant ID can NOT be empty...', 'merchantId');
  }
  if (!/^\d+$/.test(values.merchantId.trim())) {
    return fail('Merchant ID must be Numeric...', 'merchantId');
  }
  if (!values.merchantName.trim()) {
    return fail('Merchant Name can NOT be empty...', 'merchantName');
  }
  if (!values.merchantCity.trim()) {
    return fail('Merchant City can NOT be empty...', 'merchantCity');
  }
  if (!values.merchantZip.trim()) {
    return fail('Merchant Zip can NOT be empty...', 'merchantZip');
  }
  const confirm = values.confirm.trim().toUpperCase();
  if (!confirm || confirm === 'N') {
    return fail('Confirm to add this transaction...', 'confirm');
  }
  if (confirm !== 'Y') {
    return fail('Invalid value. Valid values are (Y/N)...', 'confirm');
  }
  return ok();
}

// COBIL00C
export function validateBillPayment(
  acctId: string,
  currBal: number | null,
  confirm: string,
): ValidationResult {
  if (!acctId.trim()) {
    return fail('Acct ID can NOT be empty...', 'acctId');
  }
  if (currBal !== null && currBal <= 0) {
    return fail('You have nothing to pay...', 'acctId');
  }
  const c = confirm.trim().toUpperCase();
  if (!c) {
    return fail('Confirm to make a bill payment...', 'confirm');
  }
  if (c !== 'Y' && c !== 'N') {
    return fail('Invalid value. Valid values are (Y/N)...', 'confirm');
  }
  if (c === 'N') {
    return fail('Confirm to make a bill payment...', 'confirm');
  }
  return ok();
}

// CORPT00C
export interface ReportFormValues {
  reportType: '' | 'MONTHLY' | 'YEARLY' | 'CUSTOM';
  startMonth: string;
  startDay: string;
  startYear: string;
  endMonth: string;
  endDay: string;
  endYear: string;
  confirm: string;
}

export function validateReportRequest(values: ReportFormValues): ValidationResult {
  if (!values.reportType) {
    return fail('Select a report type to print report...', 'reportType');
  }
  if (values.reportType === 'CUSTOM') {
    if (!values.startMonth.trim()) return fail('Start Date - Month can NOT be empty...', 'startMonth');
    if (!values.startDay.trim()) return fail('Start Date - Day can NOT be empty...', 'startDay');
    if (!values.startYear.trim()) return fail('Start Date - Year can NOT be empty...', 'startYear');
    if (!values.endMonth.trim()) return fail('End Date - Month can NOT be empty...', 'endMonth');
    if (!values.endDay.trim()) return fail('End Date - Day can NOT be empty...', 'endDay');
    if (!values.endYear.trim()) return fail('End Date - Year can NOT be empty...', 'endYear');

    const sm = Number(values.startMonth);
    const sd = Number(values.startDay);
    const sy = Number(values.startYear);
    if (!/^\d{1,2}$/.test(values.startMonth) || sm < 1 || sm > 12) {
      return fail('Start Date - Not a valid Month...', 'startMonth');
    }
    if (!/^\d{1,2}$/.test(values.startDay) || sd < 1 || sd > 31) {
      return fail('Start Date - Not a valid Day...', 'startDay');
    }
    if (!/^\d{4}$/.test(values.startYear) || sy < 1900 || sy > 2099) {
      return fail('Start Date - Not a valid Year...', 'startYear');
    }
    if (!isValidYMD(values.startYear, values.startMonth, values.startDay)) {
      return fail('Start Date - Not a valid date...', 'startDay');
    }

    const em = Number(values.endMonth);
    const ed = Number(values.endDay);
    const ey = Number(values.endYear);
    if (!/^\d{1,2}$/.test(values.endMonth) || em < 1 || em > 12) {
      return fail('End Date - Not a valid Month...', 'endMonth');
    }
    if (!/^\d{1,2}$/.test(values.endDay) || ed < 1 || ed > 31) {
      return fail('End Date - Not a valid Day...', 'endDay');
    }
    if (!/^\d{4}$/.test(values.endYear) || ey < 1900 || ey > 2099) {
      return fail('End Date - Not a valid Year...', 'endYear');
    }
    if (!isValidYMD(values.endYear, values.endMonth, values.endDay)) {
      return fail('End Date - Not a valid date...', 'endDay');
    }
  }

  const c = values.confirm.trim().toUpperCase();
  if (c !== 'Y' && c !== 'N') {
    return fail('Invalid value. Valid values are (Y/N)...', 'confirm');
  }
  if (c === 'N') {
    return fail('Please confirm to print the report...', 'confirm');
  }
  return ok();
}

// COUSR01C / COUSR02C
export interface UserFormValues {
  userId: string;
  firstName: string;
  lastName: string;
  password: string;
  userType: string;
}

export function validateUserForm(
  values: UserFormValues,
  requirePassword = true,
): ValidationResult {
  if (!values.firstName.trim()) return fail('First Name can NOT be empty...', 'firstName');
  if (!values.lastName.trim()) return fail('Last Name can NOT be empty...', 'lastName');
  if (!values.userId.trim()) return fail('User ID can NOT be empty...', 'userId');
  if (values.userId.trim().length > 8) return fail('User ID must be at most 8 characters', 'userId');
  if (requirePassword && !values.password.trim()) {
    return fail('Password can NOT be empty...', 'password');
  }
  if (values.password.trim().length > 8) {
    return fail('Password must be at most 8 characters', 'password');
  }
  const t = values.userType.trim().toUpperCase();
  if (!t) return fail('User Type can NOT be empty...', 'userType');
  if (t !== 'A' && t !== 'U') {
    return fail('User Type must be A (Admin) or U (User)...', 'userType');
  }
  return ok();
}
