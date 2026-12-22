import { describe, expect, it } from 'vitest';
import {
  isValidIsoDate,
  validateAccountIdSearch,
  validateAccountUpdateForm,
  validateBillPaymentConfirm,
  validateBillPaymentLookup,
  validateCardListFilters,
  validateCardLookup,
  validateCardUpdate,
  validateMenuOption,
  validateReportForm,
  validateSignon,
  validateTranIdSearch,
  validateTranListFilter,
  validateTransactionAdd,
  validateUserAdd,
  validateUserUpdate,
} from './validators';
import { MockApiServer } from '../api/mock';

describe('date validation (CSUTLDTC equivalent)', () => {
  it('accepts valid leap and non-leap dates', () => {
    expect(isValidIsoDate('2024-02-29')).toBe(true);
    expect(isValidIsoDate('2024-01-15')).toBe(true);
  });

  it('rejects impossible calendar dates', () => {
    expect(isValidIsoDate('2023-02-29')).toBe(false);
    expect(isValidIsoDate('2024-04-31')).toBe(false);
    expect(isValidIsoDate('2024-13-01')).toBe(false);
    expect(isValidIsoDate('24-01-01')).toBe(false);
  });
});

describe('COSGN00 / COMEN01 / COADM01 validations', () => {
  it('requires userId and password', () => {
    expect(validateSignon('', 'PASS')).toEqual({ error: 'Please enter User ID ...', field: 'USERID' });
    expect(validateSignon('USER0001', '')).toEqual({ error: 'Please enter Password ...', field: 'PASSWD' });
    expect(validateSignon('USER0001', 'PASSWORD')).toBeNull();
  });

  it('validates menu option against allowed numbers', () => {
    expect(validateMenuOption('99', [1, 2, 3])).toEqual({
      error: 'Please enter a valid option number...',
      field: 'OPTION',
    });
    expect(validateMenuOption('abc', [1, 2, 3])).toEqual({
      error: 'Please enter a valid option number...',
      field: 'OPTION',
    });
    expect(validateMenuOption('2', [1, 2, 3])).toBeNull();
  });
});

describe('COACTVW / COACTUP validations', () => {
  it('validates account search id', () => {
    expect(validateAccountIdSearch('')?.field).toBe('ACCTSID');
    expect(validateAccountIdSearch('00000000000')?.error).toBe(
      'Account Filter must  be a non-zero 11 digit number',
    );
    expect(validateAccountIdSearch('abc')?.field).toBe('ACCTSID');
    expect(validateAccountIdSearch('00000000001')).toBeNull();
  });

  it('validates COACTUP edit fields', () => {
    const valid = {
      activeStatus: 'Y',
      opnYear: '2020',
      opnMon: '01',
      opnDay: '15',
      expYear: '2028',
      expMon: '01',
      expDay: '15',
      risYear: '2024',
      risMon: '01',
      risDay: '15',
      creditLimit: '5000.00',
      cashCreditLimit: '1000.00',
      currBal: '-12.50',
      currCycCredit: '0.00',
      currCycDebit: '12.50',
      ssn1: '123',
      ssn2: '45',
      ssn3: '6789',
      dobYear: '1985',
      dobMon: '06',
      dobDay: '15',
      ficoScore: '740',
      firstName: 'John',
      middleName: 'A',
      lastName: 'Doe',
      addrLine1: '10 Main St',
      addrStateCd: 'NY',
      addrZip: '10121',
      addrCountryCd: 'USA',
      ph1a: '212',
      ph1b: '555',
      ph1c: '0101',
      ph2a: '',
      ph2b: '',
      ph2c: '',
      priCardHolderInd: 'Y',
    };
    expect(validateAccountUpdateForm(valid)).toBeNull();
    expect(validateAccountUpdateForm({ ...valid, activeStatus: 'X' })?.field).toBe('ACSTTUS');
    expect(validateAccountUpdateForm({ ...valid, ficoScore: '250' })?.field).toBe('ACSTFCO');
    expect(validateAccountUpdateForm({ ...valid, firstName: 'John1' })?.field).toBe('ACSFNAM');
    expect(validateAccountUpdateForm({ ...valid, dobYear: '2023', dobMon: '02', dobDay: '29' })?.field).toBe(
      'DOBYEAR',
    );
  });
});

describe('COCRDLI / COCRDSL / COCRDUP validations', () => {
  it('validates card list optional filters', () => {
    expect(validateCardListFilters('', '')).toBeNull();
    expect(validateCardListFilters('123', '')?.error).toBe(
      'ACCOUNT FILTER,IF SUPPLIED MUST BE A 11 DIGIT NUMBER',
    );
    expect(validateCardListFilters('', '123')?.error).toBe(
      'CARD ID FILTER,IF SUPPLIED MUST BE A 16 DIGIT NUMBER',
    );
    expect(validateCardListFilters('00000000001', '4000200030000001')).toBeNull();
  });

  it('validates card lookup and update', () => {
    expect(validateCardLookup('', '')?.error).toBe('No input received');
    expect(validateCardLookup('00000000001', '4000200030000001')).toBeNull();
    expect(validateCardUpdate('BAD NAME 1', 'Y', '12', '2030')?.error).toBe(
      'Card name can only contain alphabets and spaces',
    );
    expect(validateCardUpdate('VALID HOLDER', 'Y', '13', '2030')?.error).toBe(
      'Card expiry month must be between 1 and 12',
    );
    expect(validateCardUpdate('VALID HOLDER', 'Y', '12', '1940')?.error).toBe('Invalid card expiry year');
    expect(validateCardUpdate('VALID HOLDER', 'Y', '12', '2030')).toBeNull();
  });
});

describe('COTRN00 / COTRN01 / COTRN02 validations', () => {
  it('validates transaction list and view filters', () => {
    expect(validateTranListFilter('abc')?.error).toBe('Tran ID must be Numeric ...');
    expect(validateTranListFilter('0000000000000001')).toBeNull();
    expect(validateTranIdSearch('')?.error).toBe('Tran ID can NOT be empty...');
  });

  it('validates transaction add fields', () => {
    const base = {
      acctId: '',
      cardNum: '4000200030000001',
      typeCd: '01',
      catCd: '0001',
      source: 'POS TERM',
      desc: 'UI E2E PURCHASE',
      amt: '-00000042.00',
      origDate: '2024-01-15',
      procDate: '2024-01-15',
      merchantId: '123456789',
      merchantName: 'UI SHOP',
      merchantCity: 'TORINO',
      merchantZip: '10121',
      confirm: 'Y',
    };
    expect(validateTransactionAdd(base)).toBeNull();
    expect(validateTransactionAdd({ ...base, cardNum: '' })?.error).toBe(
      'Account or Card Number must be entered...',
    );
    expect(validateTransactionAdd({ ...base, amt: '42' })?.error).toBe(
      'Amount should be in format -99999999.99',
    );
    expect(validateTransactionAdd({ ...base, confirm: 'N' })?.error).toBe(
      'Confirm to add this transaction...',
    );
  });
});

describe('COBIL00 / CORPT00 / COUSR01-02 validations', () => {
  it('validates bill payment', () => {
    expect(validateBillPaymentLookup('')?.error).toBe('Acct ID can NOT be empty...');
    expect(validateBillPaymentConfirm('X')?.error).toBe('Invalid value. Valid values are (Y/N)...');
    expect(validateBillPaymentConfirm('Y')).toBeNull();
  });

  it('validates report form', () => {
    const empty = {
      monthly: '',
      yearly: '',
      custom: '',
      sdtMm: '',
      sdtDd: '',
      sdtYyyy: '',
      edtMm: '',
      edtDd: '',
      edtYyyy: '',
      confirm: 'Y',
    };
    expect(validateReportForm(empty)).toEqual({
      error: { error: 'Select a report type to print report...', field: 'MONTHLY' },
    });
    expect(validateReportForm({ ...empty, monthly: 'Y' })).toEqual({
      reportType: 'monthly',
      startDate: undefined,
      endDate: undefined,
    });
    expect(
      validateReportForm({
        ...empty,
        custom: 'Y',
        sdtMm: '01',
        sdtDd: '01',
        sdtYyyy: '2024',
        edtMm: '12',
        edtDd: '31',
        edtYyyy: '2024',
      }),
    ).toEqual({
      reportType: 'custom',
      startDate: '2024-01-01',
      endDate: '2024-12-31',
    });
  });

  it('validates user add and update', () => {
    expect(validateUserAdd('', 'Doe', 'USR1', 'PASS', 'U')?.error).toBe('First Name can NOT be empty...');
    expect(validateUserAdd('Jane', 'Doe', 'USR1', 'PASS', 'U')).toBeNull();
    expect(validateUserUpdate('USR1', 'Jane', 'Doe', 'A')).toBeNull();
  });
});

describe('MockApiServer smoke test', () => {
  it('supports signon, card list pagination, and user CRUD', async () => {
    const srv = new MockApiServer();
    const auth = await srv.signon('admin001', 'password');
    expect(auth.userId).toBe('ADMIN001');
    expect(auth.userType).toBe('A');

    const page1 = await srv.listCards({ page: 1 });
    expect(page1.items).toHaveLength(7);
    expect(page1.hasNext).toBe(true);

    const added = await srv.createUser({
      userId: 'TEST0001',
      firstName: 'Test',
      lastName: 'User',
      password: 'SECRET',
      userType: 'U',
    });
    expect(added.message).toBe('User TEST0001 has been added ...');
  });
});
