import { createSlice } from '@reduxjs/toolkit';

// Shell-level UI state: sidebar + active modal key (plan §4/§5 layouts).
const uiSlice = createSlice({
  name: 'ui',
  initialState: { sidebarOpen: false, activeModal: null },
  reducers: {
    toggleSidebar: (state) => {
      state.sidebarOpen = !state.sidebarOpen;
    },
    closeSidebar: (state) => {
      state.sidebarOpen = false;
    },
    openModal: (state, { payload }) => {
      state.activeModal = payload;
    },
    closeModal: (state) => {
      state.activeModal = null;
    },
  },
});

export const { toggleSidebar, closeSidebar, openModal, closeModal } = uiSlice.actions;
export default uiSlice.reducer;
