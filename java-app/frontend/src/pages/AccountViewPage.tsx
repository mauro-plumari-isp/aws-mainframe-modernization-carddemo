import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import { AccountView, ApiClientError } from '../types/api';
import { formatSsnDisplay, validateAccountId } from '../validation/validators';

export const AccountViewPage: React.FC = () => {
  const { acctId: routeAcctId } = useParams<{ acctId?: string }>();
  const [acctId, setAcctId] = useState(routeAcctId ?? '');
  const [data, setData] = useState<AccountView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>('Enter Account Number to view details');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const fetchAccount = useCallback(async (id: string) => {
    setError(null);
    setInfo(null);
    const check = validateAccountId(id, true);
    if (!check.valid) {
      setError(check.message ?? 'Invalid Account Number');
      return;
    }
    setLoading(true);
    try {
      const resp = await api.getAccount(id.trim());
      setData(resp);
      setInfo('Displaying details of given Account');
    } catch (err) {
      setData(null);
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

  const fmtAmt = (n: number) =>
    n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <BmsScreen
      tranId="CAVW"
      programName="COACTVWC"
      title="View Account"
      errorMessage={error}
      infoMessage={info}
      pfKeys={[
        {
          key: 'ENTER',
          label: loading ? 'Searching...' : 'Search',
          testId: 'pf-enter',
          onClick: () => fetchAccount(acctId),
          disabled: loading,
          variant: 'primary',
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
          <div className="field" style={{ minWidth: 240 }}>
            <label htmlFor="acct-view-id">Account Number :</label>
            <input
              id="acct-view-id"
              data-testid="account-acctId"
              type="text"
              maxLength={11}
              value={acctId}
              onChange={(e) => setAcctId(e.target.value)}
              placeholder="00000000001"
              autoFocus
            />
          </div>
          {data && (
            <button
              type="button"
              className="pf-btn"
              data-testid="account-goto-update"
              onClick={() =>
                navigate(`/accounts/update/${String(data.account.acctId).padStart(11, '0')}`)
              }
            >
              Edit Account (CAUP)
            </button>
          )}
        </div>
      </div>

      {data && (
        <>
          <div className="form-section">
            <h2 className="form-section-title">Account Details</h2>
            <div className="form-grid-3">
              <div className="field">
                <label>Active Y/N</label>
                <div className="readonly-value" data-testid="account-activeStatus">
                  {data.account.activeStatus}
                </div>
              </div>
              <div className="field">
                <label>Opened</label>
                <div className="readonly-value" data-testid="account-openDate">
                  {data.account.openDate}
                </div>
              </div>
              <div className="field">
                <label>Expiry</label>
                <div className="readonly-value" data-testid="account-expirationDate">
                  {data.account.expirationDate}
                </div>
              </div>
              <div className="field">
                <label>Reissue</label>
                <div className="readonly-value" data-testid="account-reissueDate">
                  {data.account.reissueDate}
                </div>
              </div>
              <div className="field">
                <label>Credit Limit</label>
                <div className="readonly-value" data-testid="account-creditLimit">
                  {fmtAmt(data.account.creditLimit)}
                </div>
              </div>
              <div className="field">
                <label>Cash Credit Limit</label>
                <div className="readonly-value" data-testid="account-cashCreditLimit">
                  {fmtAmt(data.account.cashCreditLimit)}
                </div>
              </div>
              <div className="field">
                <label>Current Balance</label>
                <div className="readonly-value" data-testid="account-currBal">
                  {fmtAmt(data.account.currBal)}
                </div>
              </div>
              <div className="field">
                <label>Current Cycle Credit</label>
                <div className="readonly-value" data-testid="account-currCycCredit">
                  {fmtAmt(data.account.currCycCredit)}
                </div>
              </div>
              <div className="field">
                <label>Current Cycle Debit</label>
                <div className="readonly-value" data-testid="account-currCycDebit">
                  {fmtAmt(data.account.currCycDebit)}
                </div>
              </div>
              <div className="field">
                <label>Account Group</label>
                <div className="readonly-value" data-testid="account-groupId">
                  {data.account.groupId || data.account.addrZip}
                </div>
              </div>
            </div>
          </div>

          <div className="form-section">
            <h2 className="form-section-title">Customer Details</h2>
            <div className="form-grid-3">
              <div className="field">
                <label>Customer ID</label>
                <div className="readonly-value" data-testid="account-custId">
                  {data.customer.custId}
                </div>
              </div>
              <div className="field">
                <label>SSN</label>
                <div className="readonly-value" data-testid="account-ssn">
                  {formatSsnDisplay(data.customer.ssn)}
                </div>
              </div>
              <div className="field">
                <label>Date of Birth</label>
                <div className="readonly-value" data-testid="account-dob">
                  {data.customer.dob}
                </div>
              </div>
              <div className="field">
                <label>FICO Score</label>
                <div className="readonly-value" data-testid="account-ficoCreditScore">
                  {data.customer.ficoCreditScore}
                </div>
              </div>
              <div className="field">
                <label>First Name</label>
                <div className="readonly-value" data-testid="account-firstName">
                  {data.customer.firstName}
                </div>
              </div>
              <div className="field">
                <label>Middle Name</label>
                <div className="readonly-value" data-testid="account-middleName">
                  {data.customer.middleName}
                </div>
              </div>
              <div className="field">
                <label>Last Name</label>
                <div className="readonly-value" data-testid="account-lastName">
                  {data.customer.lastName}
                </div>
              </div>
              <div className="field">
                <label>Address Line 1</label>
                <div className="readonly-value" data-testid="account-addrLine1">
                  {data.customer.addrLine1}
                </div>
              </div>
              <div className="field">
                <label>Address Line 2</label>
                <div className="readonly-value" data-testid="account-addrLine2">
                  {data.customer.addrLine2}
                </div>
              </div>
              <div className="field">
                <label>City</label>
                <div className="readonly-value" data-testid="account-addrLine3">
                  {data.customer.addrLine3}
                </div>
              </div>
              <div className="field">
                <label>State</label>
                <div className="readonly-value" data-testid="account-addrStateCd">
                  {data.customer.addrStateCd}
                </div>
              </div>
              <div className="field">
                <label>Zip</label>
                <div className="readonly-value" data-testid="account-addrZip">
                  {data.customer.addrZip}
                </div>
              </div>
              <div className="field">
                <label>Country</label>
                <div className="readonly-value" data-testid="account-addrCountryCd">
                  {data.customer.addrCountryCd}
                </div>
              </div>
              <div className="field">
                <label>Phone 1</label>
                <div className="readonly-value" data-testid="account-phoneNum1">
                  {data.customer.phoneNum1}
                </div>
              </div>
              <div className="field">
                <label>Phone 2</label>
                <div className="readonly-value" data-testid="account-phoneNum2">
                  {data.customer.phoneNum2}
                </div>
              </div>
              <div className="field">
                <label>Government Issued ID Ref</label>
                <div className="readonly-value" data-testid="account-govtIssuedId">
                  {data.customer.govtIssuedId}
                </div>
              </div>
              <div className="field">
                <label>EFT Account ID</label>
                <div className="readonly-value" data-testid="account-eftAccountId">
                  {data.customer.eftAccountId}
                </div>
              </div>
              <div className="field">
                <label>Primary Card Holder Y/N</label>
                <div className="readonly-value" data-testid="account-priCardHolderInd">
                  {data.customer.priCardHolderInd}
                </div>
              </div>
            </div>
          </div>

          {data.cards.length > 0 && (
            <div className="form-section">
              <h2 className="form-section-title">Linked Cards</h2>
              <div className="form-row-inline">
                {data.cards.map((card) => (
                  <button
                    key={card}
                    type="button"
                    className="btn-sm"
                    onClick={() => navigate(`/cards/view/${card}`)}
                  >
                    {card}
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </BmsScreen>
  );
};
