const compactDate = (value) => String(value ?? '').slice(0, 10).replace(/-/g, '');
const compactTime = (value) => String(value ?? '').replace(':', '') + '00';

export function downloadAppointmentIcs(appointment) {
  if (!appointment?.appointmentDate || !appointment?.startTime) return;
  const timezone = appointment.timezone || 'Asia/Kolkata';
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const endTime = appointment.endTime || appointment.startTime;
  const title = `Doctor appointment${appointment.doctor?.fullName ? ` - ${appointment.doctor.fullName}` : ''}`;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Doctor Appointment//EN',
    'BEGIN:VEVENT',
    `UID:${appointment.id}@doctor-appointment`,
    `DTSTAMP:${stamp}`,
    `DTSTART;TZID=${timezone}:${compactDate(appointment.appointmentDate)}T${compactTime(appointment.startTime)}`,
    `DTEND;TZID=${timezone}:${compactDate(appointment.appointmentDate)}T${compactTime(endTime)}`,
    `SUMMARY:${title}`,
    `STATUS:${appointment.status === 'CONFIRMED' ? 'CONFIRMED' : 'TENTATIVE'}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `appointment-${appointment.id}.ics`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
