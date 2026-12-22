import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AccountUpdatePage } from './pages/AccountUpdatePage';
import { AccountViewPage } from './pages/AccountViewPage';
import { AdminMenuPage } from './pages/AdminMenuPage';
import { BatchJobsPage } from './pages/BatchJobsPage';
import { BillPaymentPage } from './pages/BillPaymentPage';
import { CardListPage } from './pages/CardListPage';
import { CardUpdatePage } from './pages/CardUpdatePage';
import { CardViewPage } from './pages/CardViewPage';
import { MainMenuPage } from './pages/MainMenuPage';
import { ReportsPage } from './pages/ReportsPage';
import { SignonPage } from './pages/SignonPage';
import { TransactionAddPage } from './pages/TransactionAddPage';
import { TransactionListPage } from './pages/TransactionListPage';
import { TransactionViewPage } from './pages/TransactionViewPage';
import { UserAddPage } from './pages/UserAddPage';
import { UserDeletePage } from './pages/UserDeletePage';
import { UserListPage } from './pages/UserListPage';
import { UserUpdatePage } from './pages/UserUpdatePage';

const RequireAuth: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated) {
    return <Navigate to="/signon" replace />;
  }
  return <>{children}</>;
};

const RequireAdmin: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isAdmin } = useAuth();
  if (!isAuthenticated) {
    return <Navigate to="/signon" replace />;
  }
  if (!isAdmin) {
    return <Navigate to="/menu" replace />;
  }
  return <>{children}</>;
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/signon" element={<SignonPage />} />

          <Route
            path="/menu"
            element={
              <RequireAuth>
                <MainMenuPage />
              </RequireAuth>
            }
          />
          <Route
            path="/admin"
            element={
              <RequireAdmin>
                <AdminMenuPage />
              </RequireAdmin>
            }
          />

          <Route
            path="/accounts/view"
            element={
              <RequireAuth>
                <AccountViewPage />
              </RequireAuth>
            }
          />
          <Route
            path="/accounts/view/:acctId"
            element={
              <RequireAuth>
                <AccountViewPage />
              </RequireAuth>
            }
          />
          <Route
            path="/accounts/update"
            element={
              <RequireAuth>
                <AccountUpdatePage />
              </RequireAuth>
            }
          />
          <Route
            path="/accounts/update/:acctId"
            element={
              <RequireAuth>
                <AccountUpdatePage />
              </RequireAuth>
            }
          />

          <Route
            path="/cards"
            element={
              <RequireAuth>
                <CardListPage />
              </RequireAuth>
            }
          />
          <Route
            path="/cards/view"
            element={
              <RequireAuth>
                <CardViewPage />
              </RequireAuth>
            }
          />
          <Route
            path="/cards/view/:cardNum"
            element={
              <RequireAuth>
                <CardViewPage />
              </RequireAuth>
            }
          />
          <Route
            path="/cards/update"
            element={
              <RequireAuth>
                <CardUpdatePage />
              </RequireAuth>
            }
          />
          <Route
            path="/cards/update/:cardNum"
            element={
              <RequireAuth>
                <CardUpdatePage />
              </RequireAuth>
            }
          />

          <Route
            path="/transactions"
            element={
              <RequireAuth>
                <TransactionListPage />
              </RequireAuth>
            }
          />
          <Route
            path="/transactions/view"
            element={
              <RequireAuth>
                <TransactionViewPage />
              </RequireAuth>
            }
          />
          <Route
            path="/transactions/view/:tranId"
            element={
              <RequireAuth>
                <TransactionViewPage />
              </RequireAuth>
            }
          />
          <Route
            path="/transactions/add"
            element={
              <RequireAuth>
                <TransactionAddPage />
              </RequireAuth>
            }
          />

          <Route
            path="/bill-payment"
            element={
              <RequireAuth>
                <BillPaymentPage />
              </RequireAuth>
            }
          />
          <Route
            path="/billpayment"
            element={
              <RequireAuth>
                <BillPaymentPage />
              </RequireAuth>
            }
          />
          <Route
            path="/reports"
            element={
              <RequireAuth>
                <ReportsPage />
              </RequireAuth>
            }
          />

          <Route
            path="/admin/users"
            element={
              <RequireAdmin>
                <UserListPage />
              </RequireAdmin>
            }
          />
          <Route
            path="/users"
            element={
              <RequireAdmin>
                <UserListPage />
              </RequireAdmin>
            }
          />
          <Route
            path="/admin/users/add"
            element={
              <RequireAdmin>
                <UserAddPage />
              </RequireAdmin>
            }
          />
          <Route
            path="/users/add"
            element={
              <RequireAdmin>
                <UserAddPage />
              </RequireAdmin>
            }
          />
          <Route
            path="/admin/users/update"
            element={
              <RequireAdmin>
                <UserUpdatePage />
              </RequireAdmin>
            }
          />
          <Route
            path="/users/update"
            element={
              <RequireAdmin>
                <UserUpdatePage />
              </RequireAdmin>
            }
          />
          <Route
            path="/admin/users/update/:userId"
            element={
              <RequireAdmin>
                <UserUpdatePage />
              </RequireAdmin>
            }
          />
          <Route
            path="/admin/users/delete"
            element={
              <RequireAdmin>
                <UserDeletePage />
              </RequireAdmin>
            }
          />
          <Route
            path="/users/delete"
            element={
              <RequireAdmin>
                <UserDeletePage />
              </RequireAdmin>
            }
          />
          <Route
            path="/admin/users/delete/:userId"
            element={
              <RequireAdmin>
                <UserDeletePage />
              </RequireAdmin>
            }
          />
          <Route
            path="/admin/batch"
            element={
              <RequireAdmin>
                <BatchJobsPage />
              </RequireAdmin>
            }
          />
          <Route
            path="/batch"
            element={
              <RequireAdmin>
                <BatchJobsPage />
              </RequireAdmin>
            }
          />

          <Route path="*" element={<Navigate to="/signon" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
};
