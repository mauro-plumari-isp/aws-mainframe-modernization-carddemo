import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import type { Card } from '../types';
import { padAcctId, validateCardLookup } from '../validation/validators';

export function CardViewScreen() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [acctId, setAcctId] = useState(searchParams.get('acctId') ?? '');
  const [cardNum, setCardNum] = useState(searchParams.get('cardNum') ?? '');
  const [card, setCard] = useState<Card | null>(null);
  const [infoMsg, setInfoMsg] = useState('Please enter Account and Card Number');
  const [errMsg, setErrMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const fetchCard = useCallback(async (acctRaw: string, cardRaw: string) => {
    const vErr = validateCardLookup(acctRaw, cardRaw);
    if (vErr) {
      setErrMsg(vErr.error);
      setCard(null);
      return;
    }
    setBusy(true);
    setErrMsg('');
    try {
      const res = await api.getCard(cardRaw.trim());
      if (acctRaw.trim() && Number(acctRaw.trim()) !== res.acctId) {
        setCard(null);
        setErrMsg('Did not find cards for this search condition');
      } else {
        setCard(res);
        setAcctId(padAcctId(res.acctId));
        setInfoMsg('Displaying requested details');
      }
    } catch (err) {
      setCard(null);
      setErrMsg(err instanceof ApiError ? err.message : 'Error reading Card Data File');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    const initialCard = searchParams.get('cardNum');
    const initialAcct = searchParams.get('acctId') ?? '';
    if (initialCard) {
      void fetchCard(initialAcct, initialCard);
    }
  }, [searchParams, fetchCard]);

  const [expYear, expMon] = card ? card.expirationDate.split('-') : ['', ''];

  return (
    <BmsScreen
      trnName="CCDL"
      pgmName="COCRDSLC"
      heading="Credit Card Detail"
      infoMsg={infoMsg}
      showInfoMsg
      errMsg={errMsg}
      onSubmit={() => void fetchCard(acctId, cardNum)}
      fkeys={[
        { id: 'ENTER', label: 'ENTER=Search Cards', onClick: () => void fetchCard(acctId, cardNum), variant: 'primary', disabled: busy },
        { id: 'PF3', label: 'F3=Exit', onClick: () => navigate('/menu') },
      ]}
    >
      <div style={{ maxWidth: 560, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="bms-field">
          <label className="bms-label" htmlFor="crdsl-acct">
            Account Number :
          </label>
          <input
            id="crdsl-acct"
            data-testid="ACCTSID"
            className="bms-input"
            maxLength={11}
            autoFocus
            value={acctId}
            onChange={(e) => setAcctId(e.target.value)}
            style={{ width: 160 }}
          />
        </div>

        <div className="bms-field">
          <label className="bms-label" htmlFor="crdsl-card">
            Card Number :
          </label>
          <input
            id="crdsl-card"
            data-testid="CARDSID"
            className="bms-input"
            maxLength={16}
            value={cardNum}
            onChange={(e) => setCardNum(e.target.value)}
            style={{ width: 200 }}
          />
        </div>

        <hr className="bms-divider" />

        <div className="bms-field">
          <span className="bms-label">Name on Card :</span>
          <span className="bms-output" data-testid="CRDNAME">
            {card?.embossedName ?? ''}
          </span>
        </div>

        <div className="bms-field">
          <span className="bms-label">Card Active Y/N :</span>
          <span className="bms-output" data-testid="CRDSTCD">
            {card?.activeStatus ?? ''}
          </span>
        </div>

        <div className="bms-field">
          <span className="bms-label">Expiry Date :</span>
          <span className="bms-inline-group">
            <span className="bms-output" data-testid="EXPMON">
              {expMon}
            </span>
            <span className="bms-sep">/</span>
            <span className="bms-output" data-testid="EXPYEAR">
              {expYear}
            </span>
          </span>
        </div>
      </div>
    </BmsScreen>
  );
}
