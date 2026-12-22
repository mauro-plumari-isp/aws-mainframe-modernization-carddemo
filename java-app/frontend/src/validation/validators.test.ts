import { describe, expect, it } from 'vitest';
import {
  AccountFormValues,
  formatCobolTranAmount,
  formatSsnDisplay,
  isValidIsoDate,
  isValidPhone,
  isValidSsn,
  TransactionAddValues,
  validateAccountId,
  validateAccountUpdate,
  validateBillPayment,
  validateCardNumber,
  validateCardUpdate,
  validateReportRequest,
  validateSignon,
  validateTransactionAdd,
  validateUserForm,
} from './validators';

const validAccountForm: AccountFormValues = {
  activeStatus: 'Y',
  currBal: '194.00',
  creditLimit: '2020.00',
  cashCreditLimit: '1020.00',
  openDate: '2014-11-20',
  expirationDate: '2025-05-20',
  reissueDate: '2025-05-20',
  currCycCredit: '0.00',
  currCycDebit: '194.00',
  groupId: 'A000000000',
  firstName: 'Immanuel',
  middleName: 'Madeline',
  lastName: 'Kessler',
  addrLine1: '618 Deshaun Route',
  addrLine2: 'Apt 802',
  addrLine3: 'Altenwerthshire',
  addrStateCd: 'NC',
  addrCountryCd: 'USA',
  addrZip: '27514',
  phoneNum1: '(908)119-8310',
  phoneNum2: '(373)693-8684',
  ssn: '020973888',
  govtIssuedId: '00000000000049368437',
  dob: '1961-06-08',
  eftAccountId: '0053581756',
  priCardHolderInd: 'Y',
  ficoCreditScore: '724',
};

const validTranForm: TransactionAddValues = {
  acctId: '00000000001',
  cardNum: '',
  typeCd: '01',
  catCd: '0001',
  source: 'ONLINE',
  description: 'TEST PURCHASE',
  amount: '125.50',
  origDate: '2026-12-20',
  procDate: '2026-12-21',
  merchantId: '100001',
  merchantName: 'ACME STORE',
  merchantCity: 'CHARLOTTE',
  merchantZip: '28202',
  confirm: 'Y',
};

describe('COSGN00C signon validation', () => {
  it('rejects empty userId and password with COBOL messages', () => {
    expect(validateSignon('', 'PASS')).toEqual({
      valid: false,
      message: 'Please enter User ID ...',
      field: 'userId',
    });
    expect(validateSignon('USER0001', '')).toEqual({
      valid: false,
      message: 'Please enter Password ...',
      field: 'password',
    });
    expect(validateSignon('USER0001', 'PASSWORD').valid).toBe(true);
  });
});

describe('Account and Card filter validation', () => {
  it('enforces 11-digit non-zero account numbers', () => {
    expect(validateAccountId('00000000001').valid).toBe(true);
    expect(validateAccountId('', false).valid).toBe(true);
    expect(validateAccountId('12345').valid).toBe(false);
    expect(validateAccountId('00000000000').valid).toBe(false);
  });

  it('enforces 16-digit non-zero card numbers', () => {
    expect(validateCardNumber('4000000000000001').valid).toBe(true);
    expect(validateCardNumber('', false).valid).toBe(true);
    expect(validateCardNumber('4000').valid).toBe(false);
    expect(validateCardNumber('0000000000000000').valid).toBe(false);
  });
});

describe('COACTUPC account update validation', () => {
  it('accepts valid account & customer record', () => {
    expect(validateAccountUpdate(validAccountForm).valid).toBe(true);
  });

  it('rejects invalid status, state, zip, phone, SSN, and FICO', () => {
    expect(validateAccountUpdate({ ...validAccountForm, activeStatus: 'X' }).field).toBe('activeStatus');
    expect(validateAccountUpdate({ ...validAccountForm, addrStateCd: 'ZZ' }).field).toBe('addrStateCd');
    expect(validateAccountUpdate({ ...validAccountForm, addrStateCd: 'NC', addrZip: '10001' }).message).toBe('Invalid zip code for state');
    expect(validateAccountUpdate({ ...validAccountForm, addrZip: '1234' }).field).toBe('addrZip');
    expect(validateAccountUpdate({ ...validAccountForm, phoneNum1: '908-119-8310' }).field).toBe('phoneNum1');
    expect(validateAccountUpdate({ ...validAccountForm, ssn: '666123456' }).field).toBe('ssn');
    expect(validateAccountUpdate({ ...validAccountForm, ssn: '905123456' }).field).toBe('ssn');
    expect(validateAccountUpdate({ ...validAccountForm, ficoCreditScore: '299' }).field).toBe('ficoCreditScore');
    expect(validateAccountUpdate({ ...validAccountForm, ficoCreditScore: '851' }).field).toBe('ficoCreditScore');
    expect(validateAccountUpdate({ ...validAccountForm, firstName: 'John123' }).field).toBe('firstName');
    expect(validateAccountUpdate({ ...validAccountForm, dob: '2026-02-30' }).field).toBe('dob');
  });

  it('validates helper primitives', () => {
    expect(isValidIsoDate('2024-02-29')).toBe(true);
    expect(isValidIsoDate('2025-02-29')).toBe(false);
    expect(isValidPhone('(908)119-8310')).toBe(true);
    expect(isValidPhone('(000)119-8310')).toBe(false);
    expect(isValidSsn('123456789')).toBe(true);
    expect(isValidSsn('000456789')).toBe(false);
    expect(formatSsnDisplay('123456789')).toBe('123-45-6789');
  });
});

describe('COCRDUPC card update validation', () => {
  it('accepts valid card fields and rejects invalid values with COBOL messages', () => {
    expect(
      validateCardUpdate({
        embossedName: 'IMMANUEL KESSLER',
        activeStatus: 'Y',
        expiryMonth: '05',
        expiryYear: '2027',
      }).valid,
    ).toBe(true);

    expect(
      validateCardUpdate({
        embossedName: 'JOHN123',
        activeStatus: 'Y',
        expiryMonth: '05',
        expiryYear: '2027',
      }).message,
    ).toBe('Card name can only contain alphabets and spaces');

    expect(
      validateCardUpdate({
        embossedName: 'JOHN DOE',
        activeStatus: 'X',
        expiryMonth: '05',
        expiryYear: '2027',
      }).message,
    ).toBe('Card Active Status must be Y or N');

    expect(
      validateCardUpdate({
        embossedName: 'JOHN DOE',
        activeStatus: 'Y',
        expiryMonth: '13',
        expiryYear: '2027',
      }).message,
    ).toBe('Card expiry month must be between 1 and 12');

    expect(
      validateCardUpdate({
        embossedName: 'JOHN DOE',
        activeStatus: 'Y',
        expiryMonth: '05',
        expiryYear: '1900',
      }).message,
    ).toBe('Invalid card expiry year');
  });
});

describe('COTRN02C transaction add validation', () => {
  it('accepts valid transaction and rejects missing/bad inputs', () => {
    expect(validateTransactionAdd(validTranForm).valid).toBe(true);
    expect(
      validateTransactionAdd({ ...validTranForm, acctId: '', cardNum: '' }).message,
    ).toBe('Account or Card Number must be entered...');
    expect(
      validateTransactionAdd({ ...validTranForm, amount: '125' }).message,
    ).toBe('Amount should be in format -99999999.99');
    expect(
      validateTransactionAdd({ ...validTranForm, origDate: '2026-02-30' }).message,
    ).toBe('Orig Date - Not a valid date...');
    expect(
      validateTransactionAdd({ ...validTranForm, confirm: 'N' }).message,
    ).toBe('Confirm to add this transaction...');
    expect(
      validateTransactionAdd({ ...validTranForm, confirm: 'X' }).message,
    ).toBe('Invalid value. Valid values are (Y/N)...');
    expect(formatCobolTranAmount('125.50')).toBe('+00000125.50');
    expect(formatCobolTranAmount('-42.05')).toBe('-00000042.05');
    expect(formatCobolTranAmount('+00000125.50')).toBe('+00000125.50');
  });
});

describe('COBIL00C bill payment validation', () => {
  it('matches COBOL messages for empty acct, zero balance, and confirmation', () => {
    expect(validateBillPayment('', 100, 'Y').message).toBe('Acct ID can NOT be empty...');
    expect(validateBillPayment('00000000001', 0, 'Y').message).toBe('You have nothing to pay...');
    expect(validateBillPayment('00000000001', 100, '').message).toBe(
      'Confirm to make a bill payment...',
    );
    expect(validateBillPayment('00000000001', 100, 'Z').message).toBe(
      'Invalid value. Valid values are (Y/N)...',
    );
    expect(validateBillPayment('00000000001', 100, 'Y').valid).toBe(true);
  });
});

describe('CORPT00C report validation', () => {
  it('validates report type, custom dates, and confirmation', () => {
    expect(
      validateReportRequest({
        reportType: '',
        startMonth: '',
        startDay: '',
        startYear: '',
        endMonth: '',
        endDay: '',
        endYear: '',
        confirm: 'Y',
      }).message,
    ).toBe('Select a report type to print report...');

    expect(
      validateReportRequest({
        reportType: 'MONTHLY',
        startMonth: '',
        startDay: '',
        startYear: '',
        endMonth: '',
        endDay: '',
        endYear: '',
        confirm: 'Y',
      }).valid,
    ).toBe(true);

    expect(
      validateReportRequest({
        reportType: 'CUSTOM',
        startMonth: '02',
        startDay: '30',
        startYear: '2026',
        endMonth: '03',
        endDay: '01',
        endYear: '2026',
        confirm: 'Y',
      }).message,
    ).toBe('Start Date - Not a valid date...');
  });
});

describe('COUSR01C/02C user form validation', () => {
  it('enforces required fields, optional password on update, and A/U type', () => {
    expect(
      validateUserForm({
        userId: 'USER0009',
        firstName: 'JANE',
        lastName: 'DOE',
        password: 'PASSWORD',
        userType: 'U',
      }).valid,
    ).toBe(true);

    expect(
      validateUserForm(
        {
          userId: 'USER0009',
          firstName: 'JANE',
          lastName: 'DOE',
          password: '',
          userType: 'A',
        },
        false,
      ).valid,
    ).toBe(true);

    expect(
      validateUserForm({
        userId: 'USER0009',
        firstName: 'JANE',
        lastName: 'DOE',
        password: '',
        userType: 'U',
      }).message,
    ).toBe('Password can NOT be empty...');

    expect(
      validateUserForm({
        userId: 'USER0009',
        firstName: 'JANE',
        lastName: 'DOE',
        password: 'PASS',
        userType: 'X',
      }).field,
    ).toBe('userType');
  });
});
