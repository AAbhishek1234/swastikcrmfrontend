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
  const isManager = user?.role === 'admin' || user?.role === 'manager';
  const isAdmin = user?.role === 'admin';
  const stageColor = (name: string) => settings?.stages.find((s) => s.name === name)?.color || '#71717A';
  const stageCategory = (name: string) => settings?.stages.find((s) => s.name === name)?.category || 'open';
  /** Only managers confirm a sale: agents cannot move a lead into, or out of, a "won" stage. */
  const canSetStage = (from: string, to: string) => isManager || (stageCategory(to) !== 'won' && stageCategory(from) !== 'won');
  return { settings, users, user, isManager, isAdmin, stageColor, stageCategory, canSetStage };
};
