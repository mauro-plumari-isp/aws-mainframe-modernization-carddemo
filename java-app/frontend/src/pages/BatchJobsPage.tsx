import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import {
  ApiClientError,
  BatchJobDefinition,
  JobExecution,
  RejectRecord,
  StatementRecord,
} from '../types/api';

type BatchTab = 'executions' | 'rejects' | 'statements';

export const BatchJobsPage: React.FC = () => {
  const [jobs, setJobs] = useState<BatchJobDefinition[]>([]);
  const [executions, setExecutions] = useState<JobExecution[]>([]);
  const [rejects, setRejects] = useState<RejectRecord[]>([]);
  const [statements, setStatements] = useState<StatementRecord[]>([]);
  const [selectedStatement, setSelectedStatement] = useState<StatementRecord | null>(null);
  const [selectedReportText, setSelectedReportText] = useState<string | null>(null);
  const [tab, setTab] = useState<BatchTab>('executions');
  const [parmDate, setParmDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [runningJob, setRunningJob] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>('Run CardDemo batch jobs and inspect executions, rejects, and statements');
  const navigate = useNavigate();

  const refreshAll = useCallback(async () => {
    setError(null);
    try {
      const [j, e, r, s] = await Promise.all([
        api.listBatchJobs(),
        api.listBatchExecutions(),
        api.listBatchRejects(),
        api.listBatchStatements(),
      ]);
      setJobs(j);
      setExecutions(e);
      setRejects(r);
      setStatements(s);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load batch data');
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const handleRunJob = async (jobName: string) => {
    setError(null);
    setInfo(null);
    setRunningJob(jobName);
    const parameters: Record<string, string> = {};
    if (jobName === 'INTCALC') {
      parameters.parmDate = parmDate;
    } else if (jobName === 'TRANREPT') {
      parameters.startDate = startDate;
      parameters.endDate = endDate;
    }
    try {
      const exec = await api.runBatchJob(jobName, parameters);
      setInfo(`Job ${jobName} finished (${exec.executionId}) with status ${exec.status}`);
      await refreshAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : `Failed to run ${jobName}`);
    } finally {
      setRunningJob(null);
    }
  };

  const handleViewReport = async (executionId: string) => {
    setError(null);
    try {
      const rep = await api.getBatchReport(executionId);
      setSelectedReportText(rep.text);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load report text');
    }
  };

  const displayedJobs: BatchJobDefinition[] =
    jobs.length > 0
      ? jobs
      : [
          { jobName: 'POSTTRAN', description: 'Post daily transactions', cobolPrograms: ['CBTRN01C', 'CBTRN02C'], jcl: 'POSTTRAN.jcl' },
          { jobName: 'INTCALC', description: 'Calculate monthly interest', cobolPrograms: ['CBACT04C'], jcl: 'INTCALC.jcl' },
          { jobName: 'CREASTMT', description: 'Generate customer statements', cobolPrograms: ['CBSTM03A', 'CBSTM03B'], jcl: 'CREASTMT.jcl' },
          { jobName: 'TRANREPT', description: 'Generate transaction report', cobolPrograms: ['CBTRN03C'], jcl: 'TRANREPT.jcl' },
        ];

  return (
    <BmsScreen
      tranId="CBAT"
      programName="BATCHMGR"
      title="Batch Jobs Administration"
      errorMessage={error}
      infoMessage={info}
      pfKeys={[
        {
          key: 'F5',
          label: 'Refresh',
          testId: 'pf5',
          onClick: refreshAll,
          variant: 'primary',
        },
        {
          key: 'F3',
          label: 'Back',
          testId: 'pf3',
          onClick: () => navigate('/admin'),
        },
      ]}
    >
      <div className="form-section">
        <h2 className="form-section-title">Job Parameters</h2>
        <div className="form-grid-3">
          <div className="field">
            <label htmlFor="batch-parmDate">INTCALC parmDate (YYYY-MM-DD):</label>
            <input
              id="batch-parmDate"
              data-testid="batch-parmDate"
              value={parmDate}
              onChange={(e) => setParmDate(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="batch-startDate">TRANREPT startDate:</label>
            <input
              id="batch-startDate"
              data-testid="batch-startDate"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="batch-endDate">TRANREPT endDate:</label>
            <input
              id="batch-endDate"
              data-testid="batch-endDate"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="form-section">
        <h2 className="form-section-title">Run Batch Jobs</h2>
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Job Name</th>
                <th>COBOL Programs</th>
                <th>JCL</th>
                <th>Description</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {displayedJobs.map((j) => (
                <tr key={j.jobName} data-testid={`batch-job-${j.jobName}`}>
                  <td>{j.jobName}</td>
                  <td>{j.cobolPrograms.join(', ')}</td>
                  <td>{j.jcl}</td>
                  <td>{j.description}</td>
                  <td>
                    <button
                      type="button"
                      className="pf-btn pf-btn-primary"
                      data-testid={`batch-run-${j.jobName}`}
                      disabled={runningJob !== null}
                      onClick={() => handleRunJob(j.jobName)}
                    >
                      {runningJob === j.jobName ? 'Running...' : `Run ${j.jobName}`}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="tabs">
        <button
          type="button"
          className={`tab-btn ${tab === 'executions' ? 'active' : ''}`}
          data-testid="batch-tab-executions"
          onClick={() => setTab('executions')}
        >
          Executions ({executions.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'rejects' ? 'active' : ''}`}
          data-testid="batch-tab-rejects"
          onClick={() => setTab('rejects')}
        >
          Rejects ({rejects.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'statements' ? 'active' : ''}`}
          data-testid="batch-tab-statements"
          onClick={() => setTab('statements')}
        >
          Statements ({statements.length})
        </button>
      </div>

      {tab === 'executions' && (
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Execution ID</th>
                <th>Job</th>
                <th>Status</th>
                <th>Start</th>
                <th>Steps (R/W/S)</th>
                <th>Report</th>
              </tr>
            </thead>
            <tbody>
              {executions.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                    No executions recorded yet
                  </td>
                </tr>
              ) : (
                executions.map((ex, i) => (
                  <tr key={ex.executionId} data-testid={`batch-exec-row-${i}`}>
                    <td>{ex.executionId}</td>
                    <td>{ex.jobName}</td>
                    <td>
                      <span
                        className={`badge ${
                          ex.status === 'COMPLETED' ? 'badge-active' : 'badge-inactive'
                        }`}
                      >
                        {ex.status}
                      </span>
                    </td>
                    <td>{ex.startTime}</td>
                    <td>
                      {ex.steps
                        .map((s) => `${s.stepName}:${s.readCount}/${s.writeCount}/${s.skipCount}`)
                        .join(' | ')}
                    </td>
                    <td>
                      {ex.jobName === 'TRANREPT' && (
                        <button
                          type="button"
                          className="btn-sm"
                          onClick={() => handleViewReport(ex.executionId)}
                        >
                          View Report
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'rejects' && (
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Tran ID</th>
                <th>Card Number</th>
                <th>Amount</th>
                <th>Reason</th>
                <th>Description</th>
                <th>Execution</th>
              </tr>
            </thead>
            <tbody>
              {rejects.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                    No rejected transactions
                  </td>
                </tr>
              ) : (
                rejects.map((r, i) => (
                  <tr key={`${r.executionId}-${r.tranId}-${i}`} data-testid={`batch-reject-row-${i}`}>
                    <td>{r.tranId}</td>
                    <td>{r.cardNum}</td>
                    <td>{r.amount.toFixed(2)}</td>
                    <td>{r.reason}</td>
                    <td>{r.reasonDesc}</td>
                    <td>{r.executionId}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'statements' && (
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Account ID</th>
                <th>Card Number</th>
                <th>Customer ID</th>
                <th>Generated At</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {statements.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                    No statements generated yet
                  </td>
                </tr>
              ) : (
                statements.map((s, i) => (
                  <tr key={`${s.executionId}-${s.acctId}-${i}`} data-testid={`batch-stmt-row-${i}`}>
                    <td>{s.acctId}</td>
                    <td>{s.cardNum}</td>
                    <td>{s.custId}</td>
                    <td>{s.generatedAt}</td>
                    <td>
                      <button
                        type="button"
                        className="btn-sm"
                        onClick={() => setSelectedStatement(s)}
                      >
                        View Statement
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {selectedStatement && (
        <div className="form-section">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 className="form-section-title">
              Statement — Account {selectedStatement.acctId}
            </h2>
            <button type="button" className="btn-sm" onClick={() => setSelectedStatement(null)}>
              Close
            </button>
          </div>
          <pre className="report-pre" data-testid="batch-statement-text">
            {selectedStatement.text}
          </pre>
        </div>
      )}

      {selectedReportText && (
        <div className="form-section">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 className="form-section-title">TRANREPT Report</h2>
            <button type="button" className="btn-sm" onClick={() => setSelectedReportText(null)}>
              Close
            </button>
          </div>
          <pre className="report-pre" data-testid="batch-report-text">
            {selectedReportText}
          </pre>
        </div>
      )}
    </BmsScreen>
  );
};
