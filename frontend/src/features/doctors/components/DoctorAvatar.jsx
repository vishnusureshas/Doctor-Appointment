const SIZES = {
  sm: 'h-12 w-12 text-xs',
  md: 'h-14 w-14 text-sm',
  lg: 'h-20 w-20 text-lg',
};

const initials = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

export default function DoctorAvatar({ doctor, size = 'md' }) {
  const dimensions = SIZES[size] ?? SIZES.md;

  if (doctor?.profilePhoto) {
    return (
      <img
        src={doctor.profilePhoto}
        alt={doctor.fullName ?? 'Doctor'}
        className={`${dimensions} shrink-0 rounded-full object-cover`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${dimensions} flex shrink-0 items-center justify-center rounded-full bg-brand-50 font-semibold text-brand-700`}
    >
      {initials(doctor?.fullName)}
    </div>
  );
}
