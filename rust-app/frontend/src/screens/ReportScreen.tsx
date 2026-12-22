import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import { validateReportForm, type ReportFormFields } from '../validation/validators';

const EMPTY_FORM: ReportFormFields = {
  monthly: '',
  yearly: '',
  custom: '',
  sdtMm: '',
  sdtDd: '',
  sdtYyyy: '',
  edtMm: '',
  edtDd: '',
  edtYyyy: '',
  confirm: '',
};

export function ReportScreen() {
  const navigate = useNavigate();
  const [form, setForm] = useState<ReportFormFields>(EMPTY_FORM);
  const [lastJobId, setLastJobId] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

  const setField = <K extends keyof ReportFormFields>(key: K, val: string) => {
    setForm((prev) => ({ ...prev, [key]: val }));
  };

  const handleSubmit = async () => {
    const result = validateReportForm(form);
    if ('error' in result) {
      setIsSuccess(false);
      setErrMsg(result.error.error);
      return;
    }
    setBusy(true);
    setErrMsg('');
    setIsSuccess(false);
    try {
      const res = await api.submitReport({
        reportType: result.reportType,
        startDate: result.startDate,
        endDate: result.endDate,
        confirm: form.confirm.trim().toUpperCase(),
      });
      setLastJobId(res.job.jobId);
      setForm(EMPTY_FORM);
      setIsSuccess(true);
      setErrMsg(res.message);
    } catch (err) {
      setIsSuccess(false);
      setErrMsg(err instanceof ApiError ? err.message : 'Unable to Write TDQ (JOBS)...');
    } finally {
      setBusy(false);
    }
  };

  return (
    <BmsScreen
      trnName="CR00"
      pgmName="CORPT00C"
      heading="Transaction Reports"
      errMsg={errMsg}
      errIsSuccess={isSuccess}
      onSubmit={() => void handleSubmit()}
      fkeys={[
        { id: 'ENTER', label: 'ENTER=Continue', onClick: () => void handleSubmit(), variant: 'primary', disabled: busy },
        { id: 'PF3', label: 'F3=Back', onClick: () => navigate('/menu') },
      ]}
    >
      <div style={{ maxWidth: 620, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="bms-field">
          <input
            data-testid="MONTHLY"
            className="bms-input bms-sel-input"
            maxLength={1}
            autoFocus
            value={form.monthly}
            onChange={(e) => setField('monthly', e.target.value)}
          />
          <span className="bms-label" style={{ minWidth: 'auto' }}>
            Monthly (Current Month)
          </span>
        </div>

        <div className="bms-field">
          <input
            data-testid="YEARLY"
            className="bms-input bms-sel-input"
            maxLength={1}
            value={form.yearly}
            onChange={(e) => setField('yearly', e.target.value)}
          />
          <span className="bms-label" style={{ minWidth: 'auto' }}>
            Yearly (Current Year)
          </span>
        </div>

        <div className="bms-field">
          <input
            data-testid="CUSTOM"
            className="bms-input bms-sel-input"
            maxLength={1}
            value={form.custom}
            onChange={(e) => setField('custom', e.target.value)}
          />
          <span className="bms-label" style={{ minWidth: 'auto' }}>
            Custom (Date Range)
          </span>
        </div>

        <div style={{ paddingLeft: 44, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="bms-field">
            <span className="bms-label">Start Date (MM/DD/YYYY) :</span>
            <span className="bms-inline-group">
              <input data-testid="SDTMM" className="bms-input" maxLength={2} placeholder="MM" value={form.sdtMm} onChange={(e) => setField('sdtMm', e.target.value)} style={{ width: 48 }} />
              <span className="bms-sep">/</span>
              <input data-testid="SDTDD" className="bms-input" maxLength={2} placeholder="DD" value={form.sdtDd} onChange={(e) => setField('sdtDd', e.target.value)} style={{ width: 48 }} />
              <span className="bms-sep">/</span>
              <input data-testid="SDTYYYY" className="bms-input" maxLength={4} placeholder="YYYY" value={form.sdtYyyy} onChange={(e) => setField('sdtYyyy', e.target.value)} style={{ width: 72 }} />
            </span>
          </div>

          <div className="bms-field">
            <span className="bms-label">End Date (MM/DD/YYYY) :</span>
            <span className="bms-inline-group">
              <input data-testid="EDTMM" className="bms-input" maxLength={2} placeholder="MM" value={form.edtMm} onChange={(e) => setField('edtMm', e.target.value)} style={{ width: 48 }} />
              <span className="bms-sep">/</span>
              <input data-testid="EDTDD" className="bms-input" maxLength={2} placeholder="DD" value={form.edtDd} onChange={(e) => setField('edtDd', e.target.value)} style={{ width: 48 }} />
              <span className="bms-sep">/</span>
              <input data-testid="EDTYYYY" className="bms-input" maxLength={4} placeholder="YYYY" value={form.edtYyyy} onChange={(e) => setField('edtYyyy', e.target.value)} style={{ width: 72 }} />
            </span>
          </div>
        </div>

        <hr className="bms-divider" />

        <div className="bms-field">
          <label className="bms-label" htmlFor="rpt00-confirm">
            The Report will be submitted for printing. Please confirm (Y/N) :
          </label>
          <input
            id="rpt00-confirm"
            data-testid="CONFIRM"
            className="bms-input"
            maxLength={1}
            value={form.confirm}
            onChange={(e) => setField('confirm', e.target.value)}
            style={{ width: 48, textAlign: 'center' }}
          />
        </div>

        {lastJobId && (
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Submitted Job ID: <span style={{ color: 'var(--accent-cyan)' }}>{lastJobId}</span>
          </div>
        )}
      </div>
    </BmsScreen>
  );
}
