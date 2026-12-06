export const CONSULTATION_TYPE_LABELS = {
  IN_PERSON: 'In person',
  VIDEO: 'Video',
  PHONE: 'Phone',
  HOME_VISIT: 'Home visit',
  EMERGENCY: 'Emergency',
  FOLLOW_UP: 'Follow-up',
};

export const consultationLabel = (value) => CONSULTATION_TYPE_LABELS[value] ?? value ?? '—';
