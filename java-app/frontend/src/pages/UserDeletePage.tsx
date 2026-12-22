import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import { ApiClientError, UserDto } from '../types/api';

export const UserDeletePage: React.FC = () => {
  const { userId: routeUserId } = useParams<{ userId?: string }>();
  const [userId, setUserId] = useState(routeUserId ?? '');
  const [loaded, setLoaded] = useState<UserDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>('Enter User ID and press ENTER to fetch');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const fetchUser = useCallback(async (id: string) => {
    setError(null);
    setInfo(null);
    if (!id.trim()) {
      setError('User ID can NOT be empty...');
      return;
    }
    setLoading(true);
    try {
      const resp = await api.getUser(id.trim().toUpperCase());
      setLoaded(resp);
      setUserId(resp.userId);
      setInfo('Press PF5 key to delete this user ...');
    } catch (err) {
      setLoaded(null);
      setError(err instanceof ApiClientError ? err.message : 'Unable to lookup User...');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (routeUserId) {
      fetchUser(routeUserId);
    }
  }, [routeUserId, fetchUser]);

  const handleDelete = async () => {
    if (!loaded) return;
    setError(null);
    setLoading(true);
    try {
      const resp = await api.deleteUser(loaded.userId);
      setLoaded(null);
      setUserId('');
      setInfo(resp.message);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to Update User...');
    } finally {
      setLoading(false);
    }
  };

  const handleClear = () => {
    setUserId('');
    setLoaded(null);
    setError(null);
    setInfo(null);
  };

  return (
    <BmsScreen
      tranId="CU03"
      programName="COUSR03C"
      title="Delete User"
      errorMessage={error}
      infoMessage={info}
      pfKeys={[
        {
          key: 'ENTER',
          label: loading ? 'Fetching...' : 'Fetch',
          testId: 'pf-enter',
          onClick: () => fetchUser(userId),
          disabled: loading,
          variant: 'primary',
        },
        {
          key: 'F5',
          label: 'Delete',
          testId: 'pf5',
          onClick: handleDelete,
          disabled: loading || !loaded,
          variant: 'danger',
        },
        {
          key: 'F4',
          label: 'Clear',
          testId: 'pf4',
          onClick: handleClear,
        },
        {
          key: 'F3',
          label: 'Back',
          testId: 'pf3',
          onClick: () => navigate('/admin/users'),
        },
      ]}
    >
      <div className="form-section">
        <div className="form-row-inline">
          <div className="field" style={{ minWidth: 240 }}>
            <label htmlFor="user-del-id">Enter User ID:</label>
            <input
              id="user-del-id"
              data-testid="user-userId"
              maxLength={8}
              value={userId}
              onChange={(e) => {
                setUserId(e.target.value.toUpperCase());
                setLoaded(null);
              }}
              autoFocus
            />
          </div>
        </div>
      </div>

      {loaded && (
        <div className="form-section">
          <div className="form-grid">
            <div className="field">
              <label>First Name</label>
              <div className="readonly-value" data-testid="user-detail-firstName">
                {loaded.firstName}
              </div>
            </div>
            <div className="field">
              <label>Last Name</label>
              <div className="readonly-value" data-testid="user-detail-lastName">
                {loaded.lastName}
              </div>
            </div>
            <div className="field">
              <label>User Type (A=Admin, U=User)</label>
              <div className="readonly-value" data-testid="user-detail-userType">
                {loaded.userType}
              </div>
            </div>
          </div>
        </div>
      )}
    </BmsScreen>
  );
};
