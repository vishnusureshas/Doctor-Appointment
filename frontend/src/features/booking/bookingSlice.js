import { createSlice } from '@reduxjs/toolkit';

// Booking journey state shared across slot picker -> confirm -> payment
// (plan §6.4): hold countdown survives navigation between those steps.
const bookingSlice = createSlice({
  name: 'booking',
  initialState: {
    doctorId: null,
    selectedDate: null,
    selectedSlot: null, // { startTime, endTime }
    consultationType: 'IN_PERSON',
    clinicId: null,
    holdId: null,
    holdExpiresAt: null, // ISO timestamp from 201 hold response
    appointmentId: null,
    paymentId: null,
    fee: null,
    discount: 0,
    payable: null,
    currency: null,
  },
  reducers: {
    startBooking: (state, { payload }) => {
      state.doctorId = payload.doctorId;
      state.selectedDate = payload.selectedDate;
      state.consultationType = payload.consultationType ?? 'IN_PERSON';
      state.selectedSlot = payload.selectedSlot ?? null;
      state.clinicId = payload.clinicId ?? null;
    },
    selectSlot: (state, { payload }) => {
      state.selectedSlot = payload;
    },
    holdCreated: (state, { payload }) => {
      state.holdId = payload.holdId ?? null;
      state.holdExpiresAt = payload.holdExpiresAt ?? null;
      state.appointmentId = payload.appointmentId ?? null;
      state.paymentId = payload.paymentId ?? null;
      state.fee = payload.fee ?? null;
      state.discount = payload.discount ?? 0;
      state.payable = payload.payable ?? null;
      state.currency = payload.currency ?? null;
    },
    clearBooking: () => ({
      doctorId: null,
      selectedDate: null,
      selectedSlot: null,
      consultationType: 'IN_PERSON',
      clinicId: null,
      holdId: null,
      holdExpiresAt: null,
      appointmentId: null,
      paymentId: null,
      fee: null,
      discount: 0,
      payable: null,
      currency: null,
    }),
  },
});

export const { startBooking, selectSlot, holdCreated, clearBooking } = bookingSlice.actions;
export default bookingSlice.reducer;
