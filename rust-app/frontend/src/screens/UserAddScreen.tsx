import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import { validateUserAdd } from '../validation/validators';

export function UserAddScreen() {
  const navigate = useNavigate();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [userType, setUserType] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleAdd = async () => {
    const vErr = validateUserAdd(firstName, lastName, userId, password, userType);
    if (vErr) {
      setIsSuccess(false);
      setErrMsg(vErr.error);
      return;
    }
    setBusy(true);
    setErrMsg('');
    setIsSuccess(false);
    try {
      const res = await api.createUser({
        userId: userId.trim().toUpperCase(),
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        password: password.trim(),
        userType: userType.trim().toUpperCase(),
      });
      setFirstName('');
      setLastName('');
      setUserId('');
      setPassword('');
      setUserType('');
      setIsSuccess(true);
      setErrMsg(res.message);
    } catch (err) {
      setIsSuccess(false);
      setErrMsg(err instanceof ApiError ? err.message : 'Unable to Add User...');
    } finally {
      setBusy(false);
    }
  };

  const handleClear = () => {
    setFirstName('');
    setLastName('');
    setUserId('');
    setPassword('');
    setUserType('');
    setErrMsg('');
    setIsSuccess(false);
  };

  return (
    <BmsScreen
      trnName="CU01"
      pgmName="COUSR01C"
      heading="Add User"
      errMsg={errMsg}
      errIsSuccess={isSuccess}
      onSubmit={() => void handleAdd()}
      fkeys={[
        { id: 'ENTER', label: 'ENTER=Add User', onClick: () => void handleAdd(), variant: 'primary', disabled: busy },
        { id: 'PF3', label: 'F3=Back', onClick: () => navigate('/admin') },
        { id: 'PF4', label: 'F4=Clear', onClick: handleClear },
        { id: 'PF12', label: 'F12=Exit', onClick: () => navigate('/admin') },
      ]}
    >
      <div className="bms-grid-2" style={{ maxWidth: 740 }}>
        <div className="bms-field">
          <label className="bms-label" htmlFor="usr01-fname">
            First Name :
          </label>
          <input
            id="usr01-fname"
            data-testid="FNAME"
            className="bms-input"
            maxLength={20}
            autoFocus
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            style={{ width: 200 }}
          />
        </div>
        <div className="bms-field">
          <label className="bms-label" htmlFor="usr01-lname">
            Last Name :
          </label>
          <input
            id="usr01-lname"
            data-testid="LNAME"
            className="bms-input"
            maxLength={20}
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            style={{ width: 200 }}
          />
        </div>

        <div className="bms-field">
          <label className="bms-label" htmlFor="usr01-uid">
            User ID :
          </label>
          <input
            id="usr01-uid"
            data-testid="USERID"
            className="bms-input"
            maxLength={8}
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            style={{ width: 140 }}
          />
        </div>
        <div className="bms-field">
          <label className="bms-label" htmlFor="usr01-pw">
            Password :
          </label>
          <input
            id="usr01-pw"
            data-testid="PASSWD"
            type="password"
            className="bms-input"
            maxLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={{ width: 140 }}
          />
        </div>

        <div className="bms-field">
          <label className="bms-label" htmlFor="usr01-type">
            User Type (A/U) :
          </label>
          <input
            id="usr01-type"
            data-testid="USRTYPE"
            className="bms-input"
            maxLength={1}
            value={userType}
            onChange={(e) => setUserType(e.target.value)}
            style={{ width: 48, textAlign: 'center' }}
          />
        </div>
      </div>
    </BmsScreen>
  );
}
