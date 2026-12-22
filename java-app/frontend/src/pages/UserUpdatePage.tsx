import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import { ApiClientError, UserDto, UserType } from '../types/api';
import { validateUserForm } from '../validation/validators';

export const UserUpdatePage: React.FC = () => {
  const { userId: routeUserId } = useParams<{ userId?: string }>();
  const [userId, setUserId] = useState(routeUserId ?? '');
  const [loaded, setLoaded] = useState<UserDto | null>(null);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [password, setPassword] = useState('');
  const [userType, setUserType] = useState('U');
  const [error, setError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>('Enter User ID and press ENTER to fetch');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const fetchUser = useCallback(async (id: string) => {
    setError(null);
    setErrorField(null);
    setInfo(null);
    if (!id.trim()) {
      setError('User ID can NOT be empty...');
      setErrorField('userId');
      return;
    }
    setLoading(true);
    try {
      const resp = await api.getUser(id.trim().toUpperCase());
      setLoaded(resp);
      setUserId(resp.userId);
      setFirstName(resp.firstName);
      setLastName(resp.lastName);
      setPassword('');
      setUserType(resp.userType);
      setInfo('Press PF5 key to save your updates ...');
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

  const handleSave = async (exitAfter = false) => {
    if (!loaded) return;
    setError(null);
    setErrorField(null);
    const check = validateUserForm(
      { userId: loaded.userId, firstName, lastName, password, userType },
      false,
    );
    if (!check.valid) {
      setError(check.message ?? 'Invalid user details');
      setErrorField(check.field ?? null);
      return;
    }
    setLoading(true);
    try {
      const resp = await api.updateUser(loaded.userId, {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        password: password.trim() ? password.trim().toUpperCase() : undefined,
        userType: userType.trim().toUpperCase() as UserType,
      });
      setLoaded(resp);
      setPassword('');
      setInfo(resp.message);
      if (exitAfter) {
        navigate('/admin/users');
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
        setErrorField(err.field);
      } else {
        setError('Unable to Update User...');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleClear = () => {
    setUserId('');
    setLoaded(null);
    setFirstName('');
    setLastName('');
    setPassword('');
    setUserType('U');
    setError(null);
    setErrorField(null);
    setInfo(null);
  };

  const fieldCls = (name: string) => `field ${errorField === name ? 'field-error' : ''}`;

  return (
    <BmsScreen
      tranId="CU02"
      programName="COUSR02C"
      title="Update User"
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
          label: 'Save',
          testId: 'pf5',
          onClick: () => handleSave(false),
          disabled: loading || !loaded,
          variant: loaded ? 'primary' : 'secondary',
        },
        {
          key: 'F3',
          label: loaded ? 'Save & Exit' : 'Back',
          testId: 'pf3',
          onClick: () => (loaded ? handleSave(true) : navigate('/admin/users')),
        },
        {
          key: 'F4',
          label: 'Clear',
          testId: 'pf4',
          onClick: handleClear,
        },
        {
          key: 'F12',
          label: 'Cancel',
          testId: 'pf12',
          onClick: () => navigate('/admin/users'),
        },
      ]}
    >
      <div className="form-section">
        <div className="form-row-inline">
          <div className={fieldCls('userId')} style={{ minWidth: 240 }}>
            <label htmlFor="user-upd-id">Enter User ID:</label>
            <input
              id="user-upd-id"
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
            <div className={fieldCls('firstName')}>
              <label htmlFor="user-upd-fname">First Name:</label>
              <input
                id="user-upd-fname"
                data-testid="user-firstName"
                maxLength={20}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
              />
            </div>
            <div className={fieldCls('lastName')}>
              <label htmlFor="user-upd-lname">Last Name:</label>
              <input
                id="user-upd-lname"
                data-testid="user-lastName"
                maxLength={20}
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
              />
            </div>
            <div className={fieldCls('password')}>
              <label htmlFor="user-upd-pwd">Password (8 Char, leave blank to keep):</label>
              <input
                id="user-upd-pwd"
                data-testid="user-password"
                type="password"
                maxLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <div className={fieldCls('userType')}>
              <label htmlFor="user-upd-type">User Type (A=Admin, U=User):</label>
              <input
                id="user-upd-type"
                data-testid="user-userType"
                maxLength={1}
                value={userType}
                onChange={(e) => setUserType(e.target.value.toUpperCase())}
              />
            </div>
          </div>
        </div>
      )}
    </BmsScreen>
  );
};
