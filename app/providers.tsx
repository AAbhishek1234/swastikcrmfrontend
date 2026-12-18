'use client';

import React, { useEffect, useState } from 'react';
import { Provider, useDispatch } from 'react-redux';
import { store, AppDispatch } from '../lib/store/store';
import { verifySession, logout } from '../lib/store/slices/authSlice';
import { Spinner } from '../components/ui';

function AuthInitializer({ children }: { children: React.ReactNode }) {
  const dispatch = useDispatch<AppDispatch>();
  // Only the first session check blocks the app. `auth.loading` also turns on while logging in,
  // and hiding the app then would unmount the login page mid-request.
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    dispatch(verifySession())
      .unwrap()
      .catch(() => {
        dispatch(logout());
      })
      .finally(() => setChecked(true));
  }, [dispatch]);

  if (!checked) {
    return (
      <div className="min-h-screen bg-bg-primary flex flex-col items-center justify-center font-sans">
        <Spinner size={12} />
        <p className="mt-4 text-xs tracking-wider text-text-muted">Verifying session...</p>
      </div>
    );
  }

  return <>{children}</>;
}

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <Provider store={store}>
      <AuthInitializer>{children}</AuthInitializer>
    </Provider>
  );
}
