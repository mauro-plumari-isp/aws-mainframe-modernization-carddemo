import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import { ApiClientError, UserType } from '../types/api';
import { validateUserForm } from '../validation/validators';

export const UserAddPage: React.FC = () => {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [userType, setUserType] = useState('U');
  const [error, setError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>('Enter new user details and press ENTER');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleClear = () => {
    setFirstName('');
    setLastName('');
    setUserId('');
    setPassword('');
    setUserType('U');
    setError(null);
    setErrorField(null);
    setInfo(null);
  };

  const handleAdd = async () => {
    setError(null);
    setErrorField(null);
    setInfo(null);

    const check = validateUserForm({ userId, firstName, lastName, password, userType }, true);
    if (!check.valid) {
      setError(check.message ?? 'Invalid user details');
      setErrorField(check.field ?? null);
      return;
    }

    setLoading(true);
    try {
      const resp = await api.createUser({
        userId: userId.trim().toUpperCase(),
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        password: password.trim().toUpperCase(),
        userType: userType.trim().toUpperCase() as UserType,
      });
      handleClear();
      setInfo(resp.message);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
        setErrorField(err.field);
      } else {
        setError('Unable to Add User...');
      }
    } finally {
      setLoading(false);
    }
  };

  const fieldCls = (name: string) => `field ${errorField === name ? 'field-error' : ''}`;

  return (
    <BmsScreen
      tranId="CU01"
      programName="COUSR01C"
      title="Add User"
      errorMessage={error}
      infoMessage={info}
      pfKeys={[
        {
          key: 'ENTER',
          label: loading ? 'Adding...' : 'Add User',
          testId: 'pf-enter',
          onClick: handleAdd,
          disabled: loading,
          variant: 'primary',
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
        {
          key: 'F12',
          label: 'Exit',
          testId: 'pf12',
          onClick: () => navigate('/admin'),
        },
      ]}
    >
      <div className="form-section">
        <div className="form-grid">
          <div className={fieldCls('firstName')}>
            <label htmlFor="user-add-fname">First Name:</label>
            <input
              id="user-add-fname"
              data-testid="user-firstName"
              maxLength={20}
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              autoFocus
            />
          </div>
          <div className={fieldCls('lastName')}>
            <label htmlFor="user-add-lname">Last Name:</label>
            <input
              id="user-add-lname"
              data-testid="user-lastName"
              maxLength={20}
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
            />
          </div>
          <div className={fieldCls('userId')}>
            <label htmlFor="user-add-id">User ID (8 Char):</label>
            <input
              id="user-add-id"
              data-testid="user-userId"
              maxLength={8}
              value={userId}
              onChange={(e) => setUserId(e.target.value.toUpperCase())}
            />
          </div>
          <div className={fieldCls('password')}>
            <label htmlFor="user-add-pwd">Password (8 Char):</label>
            <input
              id="user-add-pwd"
              data-testid="user-password"
              type="password"
              maxLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <div className={fieldCls('userType')}>
            <label htmlFor="user-add-type">User Type (A=Admin, U=User):</label>
            <input
              id="user-add-type"
              data-testid="user-userType"
              maxLength={1}
              value={userType}
              onChange={(e) => setUserType(e.target.value.toUpperCase())}
            />
          </div>
        </div>
      </div>
    </BmsScreen>
  );
};
