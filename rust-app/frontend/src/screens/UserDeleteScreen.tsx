import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { BmsScreen } from '../components/BmsScreen';
import type { UserRecord } from '../types';

export function UserDeleteScreen() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [usrIdIn, setUsrIdIn] = useState(searchParams.get('userId') ?? '');
  const [user, setUser] = useState<UserRecord | null>(null);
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
      setUser(res);
      setUsrIdIn(res.userId);
      setErrMsg('Press PF5 key to delete this user ...');
    } catch (err) {
      setUser(null);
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

  const handleDelete = async () => {
    const entered = usrIdIn.trim().toUpperCase();
    if (!entered) {
      setErrMsg('User ID can NOT be empty...');
      return;
    }
    if (!user || entered !== user.userId) {
      setIsSuccess(false);
      setErrMsg('Press ENTER to fetch the entered User ID before deleting...');
      return;
    }
    const uid = user.userId;
    setBusy(true);
    setErrMsg('');
    setIsSuccess(false);
    try {
      const res = await api.deleteUser(uid);
      setUser(null);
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
    setUser(null);
    setErrMsg('');
    setIsSuccess(false);
  };

  return (
    <BmsScreen
      trnName="CU03"
      pgmName="COUSR03C"
      heading="Delete User"
      errMsg={errMsg}
      errIsSuccess={isSuccess}
      onSubmit={() => void fetchUser(usrIdIn)}
      fkeys={[
        { id: 'ENTER', label: 'ENTER=Fetch', onClick: () => void fetchUser(usrIdIn), variant: 'primary', disabled: busy },
        { id: 'PF3', label: 'F3=Back', onClick: () => navigate('/admin') },
        { id: 'PF4', label: 'F4=Clear', onClick: handleClear },
        { id: 'PF5', label: 'F5=Delete', onClick: () => void handleDelete(), variant: 'danger', disabled: busy || !user },
      ]}
    >
      <div className="bms-field">
        <label className="bms-label" htmlFor="usr03-uid">
          Enter User ID :
        </label>
        <input
          id="usr03-uid"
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

      <div style={{ maxWidth: 520, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="bms-field">
          <span className="bms-label">First Name :</span>
          <span className="bms-output" data-testid="FNAME">
            {user?.firstName ?? ''}
          </span>
        </div>

        <div className="bms-field">
          <span className="bms-label">Last Name :</span>
          <span className="bms-output" data-testid="LNAME">
            {user?.lastName ?? ''}
          </span>
        </div>

        <div className="bms-field">
          <span className="bms-label">User Type (A/U) :</span>
          <span className="bms-output" data-testid="USRTYPE">
            {user?.userType ?? ''}
          </span>
        </div>
      </div>
    </BmsScreen>
  );
}
