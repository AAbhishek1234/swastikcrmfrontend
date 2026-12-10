import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { CRM_API, Settings, UserState } from '../../api';

export interface CrmState {
  settings: Settings | null;
  users: UserState[];
  loaded: boolean;
}

const initialState: CrmState = { settings: null, users: [], loaded: false };

export const loadCrmData = createAsyncThunk('crm/load', async () => {
  const [settings, users] = await Promise.all([CRM_API.getSettings(), CRM_API.listUsers(true)]);
  return { settings, users };
});

const crmSlice = createSlice({
  name: 'crm',
  initialState,
  reducers: {
    setSettings: (state, action: PayloadAction<Settings>) => { state.settings = action.payload; },
    setUsers: (state, action: PayloadAction<UserState[]>) => { state.users = action.payload; },
  },
  extraReducers: (b) => {
    b.addCase(loadCrmData.fulfilled, (state, action) => {
      state.settings = action.payload.settings;
      state.users = action.payload.users;
      state.loaded = true;
    });
    b.addCase(loadCrmData.rejected, (state) => { state.loaded = true; });
  },
});

export const { setSettings, setUsers } = crmSlice.actions;
export default crmSlice.reducer;
