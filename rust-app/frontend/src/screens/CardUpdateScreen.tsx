import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import type { Card } from '../types';
import { padAcctId, validateCardLookup, validateCardUpdate } from '../validation/validators';

function buildExpirationDate(yearRaw: string, monRaw: string, dayRaw: string): string {
  const y = Number(yearRaw.trim());
  const m = Number(monRaw.trim());
  const rawDay = Number(dayRaw || '1');
  const maxDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const clampedDay = Math.min(Math.max(1, rawDay), maxDay);
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export function CardUpdateScreen() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [acctId, setAcctId] = useState(searchParams.get('acctId') ?? '');
  const [cardNum, setCardNum] = useState(searchParams.get('cardNum') ?? '');
  const [origCard, setOrigCard] = useState<Card | null>(null);
  const [embossedName, setEmbossedName] = useState('');
  const [activeStatus, setActiveStatus] = useState('');
  const [expMon, setExpMon] = useState('');
  const [expYear, setExpYear] = useState('');
  const [expDay, setExpDay] = useState('01');
  const [infoMsg, setInfoMsg] = useState('Please enter Account and Card Number');
  const [errMsg, setErrMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const populateFromCard = (c: Card) => {
    const [yr, mo, dy] = c.expirationDate.split('-');
    setOrigCard(c);
    setAcctId(padAcctId(c.acctId));
    setCardNum(c.cardNum);
    setEmbossedName(c.embossedName);
    setActiveStatus(c.activeStatus);
    setExpMon(mo ?? '');
    setExpYear(yr ?? '');
    setExpDay(dy ?? '01');
  };

  const fetchCard = useCallback(async (acctRaw: string, cardRaw: string) => {
    const vErr = validateCardLookup(acctRaw, cardRaw);
    if (vErr) {
      setErrMsg(vErr.error);
      return;
    }
    setBusy(true);
    setErrMsg('');
    try {
      const res = await api.getCard(cardRaw.trim());
      if (acctRaw.trim() && Number(acctRaw.trim()) !== res.acctId) {
        setOrigCard(null);
        setErrMsg('Did not find cards for this search condition');
      } else {
        populateFromCard(res);
        setInfoMsg('Details of selected card shown above');
      }
    } catch (err) {
      setOrigCard(null);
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

  const handleProcess = async () => {
    if (
      !origCard ||
      cardNum.trim() !== origCard.cardNum ||
      (acctId.trim() !== '' && padAcctId(acctId.trim()) !== padAcctId(origCard.acctId))
    ) {
      await fetchCard(acctId, cardNum);
      return;
    }

    const vErr = validateCardUpdate(embossedName, activeStatus, expMon, expYear);
    if (vErr) {
      setErrMsg(vErr.error);
      return;
    }

    const nextExp = buildExpirationDate(expYear, expMon, expDay);
    if (
      embossedName.trim() === origCard.embossedName.trim() &&
      activeStatus.trim().toUpperCase() === origCard.activeStatus.trim().toUpperCase() &&
      nextExp === origCard.expirationDate
    ) {
      setErrMsg('No change detected with respect to values fetched.');
      return;
    }

    setErrMsg('');
    setInfoMsg('Changes validated.Press F5 to save');
  };

  const handleSave = async () => {
    if (
      !origCard ||
      cardNum.trim() !== origCard.cardNum ||
      (acctId.trim() && padAcctId(acctId.trim()) !== padAcctId(origCard.acctId))
    ) {
      setErrMsg('Press ENTER to fetch the entered Card before saving.');
      return;
    }
    const vErr = validateCardUpdate(embossedName, activeStatus, expMon, expYear);
    if (vErr) {
      setErrMsg(vErr.error);
      return;
    }
    setBusy(true);
    setErrMsg('');
    try {
      const nextExp = buildExpirationDate(expYear, expMon, expDay);
      const res = await api.updateCard(origCard.cardNum, {
        acctId: origCard.acctId,
        embossedName: embossedName.trim(),
        activeStatus: activeStatus.trim().toUpperCase(),
        expirationDate: nextExp,
        originalCard: origCard,
      });
      populateFromCard(res.card);
      setInfoMsg(res.message);
    } catch (err) {
      setErrMsg(err instanceof ApiError ? err.message : 'Changes unsuccessful. Please try again');
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = () => {
    if (origCard) {
      populateFromCard(origCard);
      setErrMsg('');
      setInfoMsg('Update card details presented above.');
    }
  };

  const loaded = Boolean(origCard);

  return (
    <BmsScreen
      trnName="CCUP"
      pgmName="COCRDUPC"
      heading="Credit Card Update"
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
      <div style={{ maxWidth: 620, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="bms-field">
          <label className="bms-label" htmlFor="crdup-acct">
            Account Number :
          </label>
          <input
            id="crdup-acct"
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
          <label className="bms-label" htmlFor="crdup-card">
            Card Number :
          </label>
          <input
            id="crdup-card"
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
          <label className="bms-label" htmlFor="crdup-name">
            Name on Card :
          </label>
          <input
            id="crdup-name"
            data-testid="CRDNAME"
            className="bms-input"
            maxLength={50}
            disabled={!loaded}
            value={embossedName}
            onChange={(e) => setEmbossedName(e.target.value)}
            style={{ flex: 1 }}
          />
        </div>

        <div className="bms-field">
          <label className="bms-label" htmlFor="crdup-status">
            Card Active Y/N :
          </label>
          <input
            id="crdup-status"
            data-testid="CRDSTCD"
            className="bms-input"
            maxLength={1}
            disabled={!loaded}
            value={activeStatus}
            onChange={(e) => setActiveStatus(e.target.value)}
            style={{ width: 48 }}
          />
        </div>

        <div className="bms-field">
          <span className="bms-label">Expiry Date :</span>
          <span className="bms-inline-group">
            <input
              data-testid="EXPMON"
              className="bms-input"
              maxLength={2}
              disabled={!loaded}
              value={expMon}
              onChange={(e) => setExpMon(e.target.value)}
              style={{ width: 48 }}
            />
            <span className="bms-sep">/</span>
            <input
              data-testid="EXPYEAR"
              className="bms-input"
              maxLength={4}
              disabled={!loaded}
              value={expYear}
              onChange={(e) => setExpYear(e.target.value)}
              style={{ width: 70 }}
            />
            <input data-testid="EXPDAY" type="hidden" value={expDay} />
          </span>
        </div>
      </div>
    </BmsScreen>
  );
}
