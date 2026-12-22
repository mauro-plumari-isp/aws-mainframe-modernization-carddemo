import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import type { UserRecord } from '../types';
import { validateUserUpdate } from '../validation/validators';

export function UserUpdateScreen() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [usrIdIn, setUsrIdIn] = useState(searchParams.get('userId') ?? '');
  const [origUser, setOrigUser] = useState<UserRecord | null>(null);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [password, setPassword] = useState('');
  const [userType, setUserType] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

  const fetchUser = useCallback(async (idRaw: string) => {
    const uid = idRaw.trim().toUpperCase();
    if (!uid) {
      setIsSuccess(false);
      setErrMsg('User ID can NOT be empty...');
      return;
    }
    setBusy(true);
    setErrMsg('');
    setIsSuccess(false);
    try {
      const res = await api.getUser(uid);
      setOrigUser(res);
      setUsrIdIn(res.userId);
      setFirstName(res.firstName);
      setLastName(res.lastName);
      setPassword('');
      setUserType(res.userType);
      setErrMsg('Press PF5 key to save your updates ...');
    } catch (err) {
      setOrigUser(null);
      setErrMsg(err instanceof ApiError ? err.message : 'Unable to lookup User...');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    const initial = searchParams.get('userId');
    if (initial) {
      void fetchUser(initial);
    }
  }, [searchParams, fetchUser]);

  const handleSave = async (exitAfter = false) => {
    const entered = usrIdIn.trim().toUpperCase();
    if (!origUser || entered !== origUser.userId) {
      if (exitAfter) {
        navigate('/admin');
        return;
      }
      setIsSuccess(false);
      setErrMsg('Press ENTER to fetch the entered User ID before saving...');
      return;
    }
    const uid = origUser.userId;
    const vErr = validateUserUpdate(uid, firstName, lastName, userType);
    if (vErr) {
      setIsSuccess(false);
      setErrMsg(vErr.error);
      return;
    }
    if (
      origUser &&
      firstName.trim() === origUser.firstName &&
      lastName.trim() === origUser.lastName &&
      userType.trim().toUpperCase() === origUser.userType &&
      !password.trim()
    ) {
      if (exitAfter) {
        navigate('/admin');
        return;
      }
      setIsSuccess(false);
      setErrMsg('Please modify to update ...');
      return;
    }
    setBusy(true);
    setErrMsg('');
    setIsSuccess(false);
    try {
      const res = await api.updateUser(uid, {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        password: password.trim(),
        userType: userType.trim().toUpperCase(),
      });
      setOrigUser({
        userId: uid,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        userType: userType.trim().toUpperCase(),
      });
      setPassword('');
      if (exitAfter) {
        navigate('/admin');
        return;
      }
      setIsSuccess(true);
      setErrMsg(res.message);
    } catch (err) {
      setIsSuccess(false);
      setErrMsg(err instanceof ApiError ? err.message : 'Unable to Update User...');
    } finally {
      setBusy(false);
    }
  };

  const handleClear = () => {
    setUsrIdIn('');
    setOrigUser(null);
    setFirstName('');
    setLastName('');
    setPassword('');
    setUserType('');
    setErrMsg('');
    setIsSuccess(false);
  };

  return (
    <BmsScreen
      trnName="CU02"
      pgmName="COUSR02C"
      heading="Update User"
      errMsg={errMsg}
      errIsSuccess={isSuccess}
      onSubmit={() => void fetchUser(usrIdIn)}
      fkeys={[
        { id: 'ENTER', label: 'ENTER=Fetch', onClick: () => void fetchUser(usrIdIn), variant: 'primary', disabled: busy },
        { id: 'PF3', label: 'F3=Save&Exit', onClick: () => (origUser ? void handleSave(true) : navigate('/admin')) },
        { id: 'PF4', label: 'F4=Clear', onClick: handleClear },
        { id: 'PF5', label: 'F5=Save', onClick: () => void handleSave(false), variant: 'primary', disabled: busy || !origUser },
        { id: 'PF12', label: 'F12=Cancel', onClick: () => navigate('/admin') },
      ]}
    >
      <div className="bms-field">
        <label className="bms-label" htmlFor="usr02-uid">
          Enter User ID :
        </label>
        <input
          id="usr02-uid"
          data-testid="USRIDIN"
          className="bms-input"
          maxLength={8}
          autoFocus
          value={usrIdIn}
          onChange={(e) => setUsrIdIn(e.target.value)}
          style={{ width: 150 }}
        />
      </div>

      <hr className="bms-divider" />

      <div className="bms-grid-2" style={{ maxWidth: 740 }}>
        <div className="bms-field">
          <label className="bms-label" htmlFor="usr02-fname">
            First Name :
          </label>
          <input
            id="usr02-fname"
            data-testid="FNAME"
            className="bms-input"
            maxLength={20}
            disabled={!origUser}
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            style={{ width: 200 }}
          />
        </div>
        <div className="bms-field">
          <label className="bms-label" htmlFor="usr02-lname">
            Last Name :
          </label>
          <input
            id="usr02-lname"
            data-testid="LNAME"
            className="bms-input"
            maxLength={20}
            disabled={!origUser}
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            style={{ width: 200 }}
          />
        </div>

        <div className="bms-field">
          <label className="bms-label" htmlFor="usr02-pw">
            Password :
          </label>
          <input
            id="usr02-pw"
            data-testid="PASSWD"
            type="password"
            className="bms-input"
            maxLength={8}
            disabled={!origUser}
            placeholder="(unchanged)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={{ width: 150 }}
          />
        </div>
        <div className="bms-field">
          <label className="bms-label" htmlFor="usr02-type">
            User Type (A/U) :
          </label>
          <input
            id="usr02-type"
            data-testid="USRTYPE"
            className="bms-input"
            maxLength={1}
            disabled={!origUser}
            value={userType}
            onChange={(e) => setUserType(e.target.value)}
            style={{ width: 48, textAlign: 'center' }}
          />
        </div>
      </div>
    </BmsScreen>
  );
}
