import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AccountUpdateScreen } from './screens/AccountUpdateScreen';
import { AccountViewScreen } from './screens/AccountViewScreen';
import { BatchJobsScreen } from './screens/BatchJobsScreen';
import { BillPaymentScreen } from './screens/BillPaymentScreen';
import { CardListScreen } from './screens/CardListScreen';
import { CardUpdateScreen } from './screens/CardUpdateScreen';
import { CardViewScreen } from './screens/CardViewScreen';
import { MenuScreen } from './screens/MenuScreen';
import { ReportScreen } from './screens/ReportScreen';
import { SignonScreen } from './screens/SignonScreen';
import { TransactionAddScreen } from './screens/TransactionAddScreen';
import { TransactionListScreen } from './screens/TransactionListScreen';
import { TransactionViewScreen } from './screens/TransactionViewScreen';
import { UserAddScreen } from './screens/UserAddScreen';
import { UserDeleteScreen } from './screens/UserDeleteScreen';
import { UserListScreen } from './screens/UserListScreen';
import { UserUpdateScreen } from './screens/UserUpdateScreen';

function RequireAuth({ children, adminOnly = false }: { children: ReactNode; adminOnly?: boolean }) {
  const { user, token } = useAuth();
  if (!user || !token) {
    return <Navigate to="/signon" replace />;
  }
  if (adminOnly && user.userType !== 'A') {
    return <Navigate to="/menu" replace />;
  }
  return <>{children}</>;
}

function HomeRedirect() {
  const { user, token } = useAuth();
  if (!user || !token) return <Navigate to="/signon" replace />;
  return <Navigate to={user.userType === 'A' ? '/admin' : '/menu'} replace />;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/signon" element={<SignonScreen />} />

          <Route
            path="/menu"
            element={
              <RequireAuth>
                <MenuScreen mode="user" />
              </RequireAuth>
            }
          />
          <Route
            path="/admin"
            element={
              <RequireAuth adminOnly>
                <MenuScreen mode="admin" />
              </RequireAuth>
            }
          />

          <Route
            path="/accounts/view"
            element={
              <RequireAuth>
                <AccountViewScreen />
              </RequireAuth>
            }
          />
          <Route
            path="/accounts/update"
            element={
              <RequireAuth>
                <AccountUpdateScreen />
              </RequireAuth>
            }
          />

          <Route
            path="/cards"
            element={
              <RequireAuth>
                <CardListScreen />
              </RequireAuth>
            }
          />
          <Route
            path="/cards/view"
            element={
              <RequireAuth>
                <CardViewScreen />
              </RequireAuth>
            }
          />
          <Route
            path="/cards/update"
            element={
              <RequireAuth>
                <CardUpdateScreen />
              </RequireAuth>
            }
          />

          <Route
            path="/transactions"
            element={
              <RequireAuth>
                <TransactionListScreen />
              </RequireAuth>
            }
          />
          <Route
            path="/transactions/view"
            element={
              <RequireAuth>
                <TransactionViewScreen />
              </RequireAuth>
            }
          />
          <Route
            path="/transactions/add"
            element={
              <RequireAuth>
                <TransactionAddScreen />
              </RequireAuth>
            }
          />

          <Route
            path="/bill-payment"
            element={
              <RequireAuth>
                <BillPaymentScreen />
              </RequireAuth>
            }
          />
          <Route
            path="/reports"
            element={
              <RequireAuth>
                <ReportScreen />
              </RequireAuth>
            }
          />

          <Route
            path="/users"
            element={
              <RequireAuth adminOnly>
                <UserListScreen />
              </RequireAuth>
            }
          />
          <Route
            path="/users/add"
            element={
              <RequireAuth adminOnly>
                <UserAddScreen />
              </RequireAuth>
            }
          />
          <Route
            path="/users/update"
            element={
              <RequireAuth adminOnly>
                <UserUpdateScreen />
              </RequireAuth>
            }
          />
          <Route
            path="/users/delete"
            element={
              <RequireAuth adminOnly>
                <UserDeleteScreen />
              </RequireAuth>
            }
          />

          <Route
            path="/batch"
            element={
              <RequireAuth adminOnly>
                <BatchJobsScreen />
              </RequireAuth>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
