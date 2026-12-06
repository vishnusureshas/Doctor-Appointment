import { configureStore } from '@reduxjs/toolkit';
import { setupListeners } from '@reduxjs/toolkit/query';
import authReducer from '../features/auth/authSlice';
import uiReducer from '../features/ui/uiSlice';
import bookingReducer from '../features/booking/bookingSlice';
import { api } from '../api/baseQuery';

// makeStore() lets tests build isolated stores (plan §16.2).
export function makeStore() {
  const store = configureStore({
    reducer: {
      auth: authReducer,
      ui: uiReducer,
      booking: bookingReducer,
      [api.reducerPath]: api.reducer,
    },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(api.middleware),
  });
  setupListeners(store.dispatch);
  return store;
}

export const store = makeStore();
