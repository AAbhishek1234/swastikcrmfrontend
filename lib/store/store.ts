import { configureStore } from '@reduxjs/toolkit';
import { useDispatch, useSelector } from 'react-redux';
import authReducer from './slices/authSlice';
import crmReducer from './slices/crmSlice';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    crm: crmReducer,
  },
  middleware: (getDefaultMiddleware) => getDefaultMiddleware({ serializableCheck: false }),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();

/** Settings, team and the signed-in user with role helpers. */
export const useCrm = () => {
  const settings = useAppSelector((s) => s.crm.settings);
  const users = useAppSelector((s) => s.crm.users);
  const user = useAppSelector((s) => s.auth.user);
  // Only two roles now: admin (all powers) and agent. `isManager` is kept as the name used across the pages.
  const isManager = user?.role === 'admin';
  const isAdmin = user?.role === 'admin';
  const stageColor = (name: string) => settings?.stages.find((s) => s.name === name)?.color || '#71717A';
  const stageCategory = (name: string) => settings?.stages.find((s) => s.name === name)?.category || 'open';
  /** Closed Won / Closed Lost appear only once a lead has reached "Interested" (the server checks this too). */
  const isGatedClose = (to: string) => stageCategory(to) === 'won' || to === 'Closed Lost';
  const tooEarlyToClose = (from: string) => {
    const open = (settings?.stages || []).filter((s) => s.category === 'open');
    const i = open.findIndex((s) => s.name === 'Interested');
    return i > 0 && open.slice(0, i).some((s) => s.name === from);
  };
  const canCloseFrom = (from: string, to: string) => !isGatedClose(to) || !tooEarlyToClose(from);
  /** Only admins confirm a sale. Once a lead is won its stage is locked for everyone (the server checks this too). */
  const canSetStage = (from: string, to: string) => canCloseFrom(from, to) && stageCategory(from) !== 'won'
    && (isManager || stageCategory(to) !== 'won');
  return { settings, users, user, isManager, isAdmin, stageColor, stageCategory, canSetStage, canCloseFrom };
};
