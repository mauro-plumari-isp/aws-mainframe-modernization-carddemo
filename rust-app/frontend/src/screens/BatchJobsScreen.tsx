import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import type { BatchJob } from '../types';

const AVAILABLE_JOBS = [
  'POSTTRAN',
  'INTCALC',
  'COMBTRAN',
  'CREASTMT',
  'TRANREPT',
  'TRANBKP',
  'CBEXPORT',
  'CBIMPORT',
] as const;

function badgeClass(status: BatchJob['status']): string {
  switch (status) {
    case 'PENDING':
      return 'bms-badge bms-badge-pending';
    case 'RUNNING':
      return 'bms-badge bms-badge-running';
    case 'COMPLETED':
      return 'bms-badge bms-badge-completed';
    case 'FAILED':
      return 'bms-badge bms-badge-failed';
  }
}

export function BatchJobsScreen() {
  const navigate = useNavigate();
  const [jobName, setJobName] = useState<string>('POSTTRAN');
  const [paramsText, setParamsText] = useState('{}');
  const [jobs, setJobs] = useState<BatchJob[]>([]);
  const [page, setPage] = useState(1);
  const [hasPrev, setHasPrev] = useState(false);
  const [hasNext, setHasNext] = useState(false);
  const [selectedJob, setSelectedJob] = useState<BatchJob | null>(null);
  const [artifactView, setArtifactView] = useState<{ name: string; content: string } | null>(null);
  const [errMsg, setErrMsg] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadJobs = useCallback(async (targetPage: number, silent = false) => {
    if (!silent) setErrMsg('');
    try {
      const res = await api.listBatchJobs(targetPage);
      setJobs(res.items);
      setPage(res.page);
      setHasPrev(res.hasPrev);
      setHasNext(res.hasNext);
    } catch (err) {
      if (!silent) {
        setErrMsg(err instanceof ApiError ? err.message : 'Unable to load batch jobs');
      }
    }
  }, []);

  useEffect(() => {
    void loadJobs(1);
  }, [loadJobs]);

  const hasActiveJobs = jobs.some((j) => j.status === 'PENDING' || j.status === 'RUNNING');

  useEffect(() => {
    if (!hasActiveJobs) return;
    const timer = window.setInterval(() => {
      void loadJobs(page, true);
      if (selectedJob && (selectedJob.status === 'PENDING' || selectedJob.status === 'RUNNING')) {
        void api
          .getBatchJob(selectedJob.jobId)
          .then((fresh) => setSelectedJob(fresh))
          .catch(() => undefined);
      }
    }, 1500);
    return () => window.clearInterval(timer);
  }, [hasActiveJobs, page, loadJobs, selectedJob]);

  const handleSubmitJob = async () => {
    let parsedParams: Record<string, unknown> = {};
    if (paramsText.trim()) {
      try {
        parsedParams = JSON.parse(paramsText) as Record<string, unknown>;
      } catch {
        setIsSuccess(false);
        setErrMsg('Params must be valid JSON object');
        return;
      }
    }
    setBusy(true);
    setErrMsg('');
    setIsSuccess(false);
    try {
      const created = await api.submitBatchJob(jobName, parsedParams);
      setIsSuccess(true);
      setErrMsg(`Job ${created.jobName} (${created.jobId}) submitted.`);
      setSelectedJob(created);
      setArtifactView(null);
      await loadJobs(1, true);
    } catch (err) {
      setIsSuccess(false);
      setErrMsg(err instanceof ApiError ? err.message : 'Failed to submit batch job');
    } finally {
      setBusy(false);
    }
  };

  const handleInspectJob = async (jobId: string) => {
    try {
      const detail = await api.getBatchJob(jobId);
      setSelectedJob(detail);
      setArtifactView(null);
    } catch (err) {
      setErrMsg(err instanceof ApiError ? err.message : 'Unable to fetch job detail');
    }
  };

  const handleViewArtifact = async (jobId: string, name: string) => {
    try {
      const content = await api.fetchArtifactText(jobId, name);
      setArtifactView({ name, content });
    } catch (err) {
      setErrMsg(err instanceof ApiError ? err.message : 'Unable to load artifact');
    }
  };

  const handlePrev = () => {
    if (!hasPrev || page <= 1) {
      setIsSuccess(false);
      setErrMsg('You are already at the top of the page...');
      return;
    }
    void loadJobs(page - 1);
  };

  const handleNext = () => {
    if (!hasNext) {
      setIsSuccess(false);
      setErrMsg('You are already at the bottom of the page...');
      return;
    }
    void loadJobs(page + 1);
  };

  return (
    <BmsScreen
      trnName="CBAT"
      pgmName="COBAT00C"
      heading="Batch Jobs (JCL / Control-M)"
      pageNumber={page}
      pageTestId="PAGENUM"
      errMsg={errMsg}
      errIsSuccess={isSuccess}
      onSubmit={() => void handleSubmitJob()}
      fkeys={[
        { id: 'ENTER', label: 'ENTER=Submit', onClick: () => void handleSubmitJob(), variant: 'primary', disabled: busy },
        { id: 'PF3', label: 'F3=Back', onClick: () => navigate('/admin') },
        { id: 'PF7', label: 'F7=Backward', onClick: handlePrev, disabled: busy },
        { id: 'PF8', label: 'F8=Forward', onClick: handleNext, disabled: busy },
      ]}
    >
      <div className="bms-grid-2" style={{ alignItems: 'center' }}>
        <div className="bms-field">
          <label className="bms-label" htmlFor="batch-jobname">
            Job Name :
          </label>
          <select
            id="batch-jobname"
            data-testid="JOBNAME"
            className="bms-select"
            value={jobName}
            onChange={(e) => setJobName(e.target.value)}
          >
            {AVAILABLE_JOBS.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>

        <div className="bms-field">
          <label className="bms-label" htmlFor="batch-params" style={{ minWidth: 90 }}>
            Params JSON :
          </label>
          <input
            id="batch-params"
            data-testid="JOBPARAMS"
            className="bms-input"
            value={paramsText}
            onChange={(e) => setParamsText(e.target.value)}
            style={{ flex: 1 }}
          />
          <button
            type="button"
            data-testid="SUBMIT"
            className="bms-fkey-btn primary"
            disabled={busy}
            onClick={() => void handleSubmitJob()}
          >
            Submit Job
          </button>
        </div>
      </div>

      <table className="bms-table">
        <thead>
          <tr>
            <th>Job Name</th>
            <th>Status</th>
            <th style={{ width: 64 }}>RC</th>
            <th>Submitted By</th>
            <th>Submitted At</th>
            <th style={{ width: 84 }}>Details</th>
          </tr>
        </thead>
        <tbody>
          {jobs.length === 0 ? (
            <tr>
              <td colSpan={6} style={{ color: 'var(--text-muted)', textAlign: 'center', padding: 14 }}>
                No batch jobs submitted yet.
              </td>
            </tr>
          ) : (
            jobs.map((job, idx) => {
              const n = idx + 1;
              return (
                <tr key={job.jobId}>
                  <td>{job.jobName}</td>
                  <td>
                    <span data-testid={`JOBSTAT${n}`} className={badgeClass(job.status)}>
                      {job.status}
                    </span>
                  </td>
                  <td>{job.returnCode ?? '-'}</td>
                  <td>{job.submittedBy}</td>
                  <td>{job.submittedAt.replace('T', ' ').slice(0, 19)}</td>
                  <td>
                    <button
                      type="button"
                      className="bms-fkey-btn"
                      onClick={() => void handleInspectJob(job.jobId)}
                    >
                      View
                    </button>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>

      {selectedJob && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <hr className="bms-divider" />
          <div className="bms-section-title">
            SYSOUT — {selectedJob.jobName} ({selectedJob.jobId}) [RC={selectedJob.returnCode ?? '-'}]
          </div>
          <div className="bms-log-box">
            {selectedJob.log.length > 0 ? selectedJob.log.join('\n') : '(no SYSOUT yet)'}
          </div>

          {selectedJob.artifacts.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <span className="bms-label-sm">Artifacts:</span>
              {selectedJob.artifacts.map((art) => (
                <button
                  key={art.name}
                  type="button"
                  className="bms-fkey-btn"
                  onClick={() => void handleViewArtifact(selectedJob.jobId, art.name)}
                >
                  {art.name}
                </button>
              ))}
            </div>
          )}

          {artifactView && (
            <div>
              <div className="bms-section-title">Artifact: {artifactView.name}</div>
              <div className="bms-log-box">{artifactView.content}</div>
            </div>
          )}
        </div>
      )}
    </BmsScreen>
  );
}
