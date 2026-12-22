import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import { ApiClientError, JobExecution, ReportType } from '../types/api';
import { validateReportRequest } from '../validation/validators';

export const ReportsPage: React.FC = () => {
  const [reportType, setReportType] = useState<'' | ReportType>('');
  const [startMonth, setStartMonth] = useState('');
  const [startDay, setStartDay] = useState('');
  const [startYear, setStartYear] = useState('');
  const [endMonth, setEndMonth] = useState('');
  const [endDay, setEndDay] = useState('');
  const [endYear, setEndYear] = useState('');
  const [confirm, setConfirm] = useState('');
  const [pastReports, setPastReports] = useState<JobExecution[]>([]);
  const [activeReportText, setActiveReportText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>('Select report type, confirm Y, and press ENTER');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const loadPastReports = () => {
    api
      .listReports()
      .then(setPastReports)
      .catch(() => {
        // ignore
      });
  };

  useEffect(() => {
    loadPastReports();
  }, []);

  const handleSubmit = async () => {
    setError(null);
    setInfo(null);

    const check = validateReportRequest({
      reportType,
      startMonth,
      startDay,
      startYear,
      endMonth,
      endDay,
      endYear,
      confirm,
    });
    if (!check.valid) {
      setError(check.message ?? 'Invalid report parameters');
      return;
    }

    const startDate =
      reportType === 'CUSTOM'
        ? `${startYear}-${startMonth.padStart(2, '0')}-${startDay.padStart(2, '0')}`
        : undefined;
    const endDate =
      reportType === 'CUSTOM'
        ? `${endYear}-${endMonth.padStart(2, '0')}-${endDay.padStart(2, '0')}`
        : undefined;

    setLoading(true);
    try {
      const exec = await api.submitReport({
        reportType: reportType as ReportType,
        startDate,
        endDate,
        confirm: confirm.trim().toUpperCase(),
      });
      const text = exec.summary?.reportText ? String(exec.summary.reportText) : null;
      setActiveReportText(text);
      setInfo(`Report submitted (${exec.executionId}) - Status: ${exec.status}`);
      setConfirm('');
      loadPastReports();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to submit report');
    } finally {
      setLoading(false);
    }
  };

  return (
    <BmsScreen
      tranId="CR00"
      programName="CORPT00C"
      title="Transaction Reports"
      errorMessage={error}
      infoMessage={info}
      pfKeys={[
        {
          key: 'ENTER',
          label: loading ? 'Submitting...' : 'Continue',
          testId: 'pf-enter',
          onClick: handleSubmit,
          disabled: loading,
          variant: 'primary',
        },
        {
          key: 'F3',
          label: 'Back',
          testId: 'pf3',
          onClick: () => navigate('/menu'),
        },
      ]}
    >
      <div className="form-section">
        <h2 className="form-section-title">Report Type</h2>
        <div className="form-row-inline" style={{ gap: 20 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <input
              type="radio"
              name="reportType"
              data-testid="report-type-monthly"
              checked={reportType === 'MONTHLY'}
              onChange={() => setReportType('MONTHLY')}
            />
            Monthly (Current Month)
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <input
              type="radio"
              name="reportType"
              data-testid="report-type-yearly"
              checked={reportType === 'YEARLY'}
              onChange={() => setReportType('YEARLY')}
            />
            Yearly (Current Year)
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <input
              type="radio"
              name="reportType"
              data-testid="report-type-custom"
              checked={reportType === 'CUSTOM'}
              onChange={() => setReportType('CUSTOM')}
            />
            Custom (Date Range)
          </label>
        </div>

        {reportType === 'CUSTOM' && (
          <div className="form-grid" style={{ marginTop: 14 }}>
            <div className="field">
              <label>Start Date (MM / DD / YYYY):</label>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  data-testid="report-startMonth"
                  maxLength={2}
                  style={{ width: 64 }}
                  placeholder="MM"
                  value={startMonth}
                  onChange={(e) => setStartMonth(e.target.value)}
                />
                <input
                  data-testid="report-startDay"
                  maxLength={2}
                  style={{ width: 64 }}
                  placeholder="DD"
                  value={startDay}
                  onChange={(e) => setStartDay(e.target.value)}
                />
                <input
                  data-testid="report-startYear"
                  maxLength={4}
                  style={{ width: 88 }}
                  placeholder="YYYY"
                  value={startYear}
                  onChange={(e) => setStartYear(e.target.value)}
                />
              </div>
            </div>
            <div className="field">
              <label>End Date (MM / DD / YYYY):</label>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  data-testid="report-endMonth"
                  maxLength={2}
                  style={{ width: 64 }}
                  placeholder="MM"
                  value={endMonth}
                  onChange={(e) => setEndMonth(e.target.value)}
                />
                <input
                  data-testid="report-endDay"
                  maxLength={2}
                  style={{ width: 64 }}
                  placeholder="DD"
                  value={endDay}
                  onChange={(e) => setEndDay(e.target.value)}
                />
                <input
                  data-testid="report-endYear"
                  maxLength={4}
                  style={{ width: 88 }}
                  placeholder="YYYY"
                  value={endYear}
                  onChange={(e) => setEndYear(e.target.value)}
                />
              </div>
            </div>
          </div>
        )}

        <div className="field" style={{ maxWidth: 360, marginTop: 14 }}>
          <label htmlFor="report-confirm">
            The Report will be submitted for printing. Please confirm (Y/N):
          </label>
          <input
            id="report-confirm"
            data-testid="report-confirm"
            maxLength={1}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value.toUpperCase())}
            placeholder="Y or N"
          />
        </div>
      </div>

      {activeReportText && (
        <div className="form-section">
          <h2 className="form-section-title">Report Output</h2>
          <pre className="report-pre" data-testid="report-output">
            {activeReportText}
          </pre>
        </div>
      )}

      {pastReports.length > 0 && (
        <div className="form-section">
          <h2 className="form-section-title">Past TRANREPT Executions</h2>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Execution ID</th>
                  <th>Status</th>
                  <th>Start Time</th>
                  <th>Parameters</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {pastReports.map((r) => (
                  <tr key={r.executionId}>
                    <td>{r.executionId}</td>
                    <td>{r.status}</td>
                    <td>{r.startTime}</td>
                    <td>{JSON.stringify(r.parameters)}</td>
                    <td>
                      <button
                        type="button"
                        className="btn-sm"
                        onClick={() =>
                          setActiveReportText(
                            r.summary?.reportText
                              ? String(r.summary.reportText)
                              : 'No report text in execution summary',
                          )
                        }
                      >
                        View Text
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </BmsScreen>
  );
};
