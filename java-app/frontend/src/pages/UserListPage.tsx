import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import { ApiClientError, PageResponse, UserDto } from '../types/api';

export const UserListPage: React.FC = () => {
  const [searchUserId, setSearchUserId] = useState('');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<PageResponse<UserDto>>({
    content: [],
    page: 0,
    size: 10,
    hasPrev: false,
    hasNext: false,
  });
  const [selections, setSelections] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>("Type 'U' to Update, 'D' to Delete");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const loadUsers = useCallback(async (targetPage: number, startId = searchUserId) => {
    setError(null);
    setLoading(true);
    try {
      const res = await api.listUsers({
        startUserId: startId.trim().toUpperCase() || undefined,
        page: targetPage,
        size: 10,
      });
      setData(res);
      setPage(res.page);
      setSelections({});
      if (res.content.length === 0) {
        setInfo('No users found');
      } else {
        setInfo("Type 'U' to Update, 'D' to Delete");
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to lookup User...');
    } finally {
      setLoading(false);
    }
  }, [searchUserId]);

  useEffect(() => {
    loadUsers(0, '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleContinue = () => {
    const entries = Object.entries(selections).filter(([, v]) => v.trim() !== '');
    if (entries.length > 0) {
      const [uid, action] = entries[0];
      const upper = action.trim().toUpperCase();
      if (upper === 'U') {
        navigate(`/admin/users/update/${uid}`);
        return;
      }
      if (upper === 'D') {
        navigate(`/admin/users/delete/${uid}`);
        return;
      }
      setError('Invalid selection. Valid values are U and D');
      return;
    }
    loadUsers(0, searchUserId);
  };

  const handlePrev = () => {
    if (!data.hasPrev) {
      setError('You are already at the top of the page...');
      return;
    }
    loadUsers(page - 1, searchUserId);
  };

  const handleNext = () => {
    if (!data.hasNext) {
      setError('You are already at the bottom of the page...');
      return;
    }
    loadUsers(page + 1, searchUserId);
  };

  return (
    <BmsScreen
      tranId="CU00"
      programName="COUSR00C"
      title="List Users"
      pageNumber={page + 1}
      errorMessage={error}
      infoMessage={info}
      pfKeys={[
        {
          key: 'ENTER',
          label: loading ? 'Loading...' : 'Continue',
          testId: 'pf-enter',
          onClick: handleContinue,
          disabled: loading,
          variant: 'primary',
        },
        {
          key: 'F7',
          label: 'Backward',
          testId: 'pf7',
          onClick: handlePrev,
          disabled: loading,
        },
        {
          key: 'F8',
          label: 'Forward',
          testId: 'pf8',
          onClick: handleNext,
          disabled: loading,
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
        <div className="form-row-inline">
          <div className="field" style={{ minWidth: 240 }}>
            <label htmlFor="user-search-id">Search User ID:</label>
            <input
              id="user-search-id"
              data-testid="users-search-userId"
              maxLength={8}
              value={searchUserId}
              onChange={(e) => setSearchUserId(e.target.value.toUpperCase())}
              placeholder="ADMIN001"
            />
          </div>
          <button
            type="button"
            className="pf-btn"
            onClick={() => navigate('/admin/users/add')}
          >
            Add User (CU01)
          </button>
        </div>
      </div>

      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Sel</th>
              <th>User ID</th>
              <th>First Name</th>
              <th>Last Name</th>
              <th>Type</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {data.content.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                  No users found
                </td>
              </tr>
            ) : (
              data.content.map((u, i) => (
                <tr key={u.userId} data-testid={`user-row-${i}`}>
                  <td>
                    <input
                      aria-label={`Select user ${u.userId}`}
                      data-testid={`user-sel-${i}`}
                      className="sel-input"
                      maxLength={1}
                      value={selections[u.userId] ?? ''}
                      onChange={(e) =>
                        setSelections((prev) => ({
                          ...prev,
                          [u.userId]: e.target.value.toUpperCase(),
                        }))
                      }
                    />
                  </td>
                  <td>{u.userId}</td>
                  <td>{u.firstName}</td>
                  <td>{u.lastName}</td>
                  <td>{u.userType}</td>
                  <td>
                    <button
                      type="button"
                      className="btn-sm"
                      data-testid={`user-update-${i}`}
                      onClick={() => navigate(`/admin/users/update/${u.userId}`)}
                    >
                      Update (U)
                    </button>
                    <button
                      type="button"
                      className="btn-sm btn-sm-danger"
                      data-testid={`user-delete-${i}`}
                      onClick={() => navigate(`/admin/users/delete/${u.userId}`)}
                    >
                      Delete (D)
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </BmsScreen>
  );
};
