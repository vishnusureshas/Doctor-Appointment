import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Button from '../../../components/Button';
import Icon from '../../../components/icons';
import Rating from '../../../components/Rating';
import DoctorAvatar from '../../doctors/components/DoctorAvatar';
import careTeam from '../../../assets/care-team.webp';
import { useSearchDoctorsQuery } from '../../../api/doctorsApi';
import { useGetSpecializationsQuery } from '../../../api/specializationsApi';
import { useListClinicsQuery } from '../../../api/clinicsApi';
import { unwrap, unwrapList } from '../../../utils/envelope';
import { formatMoney } from '../../../utils/format';

const CONTAINER = 'mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8';

const STEPS = [
  {
    title: 'Search',
    description: 'Filter by specialty, location, fee, language, and availability to find the right fit.',
    icon: 'search',
    accent: 'from-brand-500 to-sky-500',
  },
  {
    title: 'Book',
    description: 'Choose a time that works for you and confirm your appointment in a few taps.',
    icon: 'calendar',
    accent: 'from-accent-500 to-teal-500',
  },
  {
    title: 'Consult',
    description: 'Meet your doctor in person, by video, or over the phone and get the care you need.',
    icon: 'video',
    accent: 'from-violet-500 to-fuchsia-500',
  },
];

const FEATURES = [
  {
    title: 'Verified specialists',
    description: 'Every doctor is reviewed before they can receive bookings.',
    icon: 'shield',
    tone: 'bg-emerald-50 text-emerald-600',
  },
  {
    title: 'Flexible consultations',
    description: 'Book in-person, video, or phone appointments around your day.',
    icon: 'video',
    tone: 'bg-brand-50 text-brand-600',
  },
  {
    title: 'Records in one place',
    description: 'Keep prescriptions, notes, and appointment history within reach.',
    icon: 'file',
    tone: 'bg-violet-50 text-violet-600',
  },
  {
    title: 'Simple, secure payments',
    description: 'Pay online with clear pricing and protected checkout.',
    icon: 'creditCard',
    tone: 'bg-amber-50 text-amber-600',
  },
];

const HIGHLIGHTS = [
  { icon: 'shield', title: 'Verified specialists', description: 'Reviewed before they can accept bookings.' },
  { icon: 'calendar', title: 'Same-day care', description: 'Find a slot that fits your schedule.' },
  { icon: 'lock', title: 'Private by default', description: 'Your records stay secure and access-controlled.' },
  { icon: 'creditCard', title: 'Clear pricing', description: 'Know the cost before you confirm.' },
];

const CONSULTATION_TYPES = [
  { icon: 'video', label: 'Video visits' },
  { icon: 'building', label: 'In-person' },
  { icon: 'phone', label: 'Phone consults' },
];

const TESTIMONIALS = [
  {
    quote:
      'Booking took under a minute, and my video consult started right on time. The whole experience felt effortless.',
    name: 'Priya S.',
    role: 'Patient',
    initials: 'PS',
    accent: 'from-brand-500 to-sky-500',
  },
  {
    quote:
      'I could compare specialists by experience and fee before choosing. No surprises, no guesswork.',
    name: 'Daniel M.',
    role: 'Patient',
    initials: 'DM',
    accent: 'from-accent-500 to-teal-500',
  },
  {
    quote:
      'Prescriptions and notes live in one place, so follow-ups are simple. This is how care should feel.',
    name: 'Anita R.',
    role: 'Patient',
    initials: 'AR',
    accent: 'from-violet-500 to-fuchsia-500',
  },
];

const FAQS = [
  {
    question: 'How do I book an appointment?',
    answer:
      'Search by doctor, specialty, or city, choose a time that works for you, and confirm your booking in a few taps.',
  },
  {
    question: 'Can I consult a doctor online?',
    answer:
      'Yes. Where a doctor offers video or phone consultations, you can book them directly from their profile.',
  },
  {
    question: 'Are the doctors verified?',
    answer:
      'Every doctor is reviewed by our care team before they can receive bookings, so you can book with confidence.',
  },
  {
    question: 'Where can I find my health records?',
    answer:
      'Your appointments, prescriptions, and medical notes stay together in your account for easy access anytime.',
  },
];

const SPECIALIZATION_ACCENTS = [
  'from-brand-500 to-sky-500',
  'from-accent-500 to-teal-500',
  'from-violet-500 to-fuchsia-500',
  'from-amber-500 to-orange-500',
  'from-rose-500 to-pink-500',
  'from-cyan-500 to-blue-500',
  'from-emerald-500 to-lime-500',
  'from-indigo-500 to-violet-500',
];

const SPECIALIZATION_ICONS = [
  [/cardio|heart/i, 'heart'],
  [/derma|skin/i, 'sparkles'],
  [/pediatric|child|baby/i, 'baby'],
  [/ortho|bone|joint/i, 'bone'],
  [/eye|ophthal/i, 'eye'],
  [/dent|tooth/i, 'tooth'],
  [/neuro|brain/i, 'brain'],
  [/general|family|physician/i, 'stethoscope'],
];

const FALLBACK_SPECIALTIES = [
  { id: 'cardiology', name: 'Cardiology', slug: 'cardiology' },
  { id: 'dermatology', name: 'Dermatology', slug: 'dermatology' },
  { id: 'pediatrics', name: 'Pediatrics', slug: 'pediatrics' },
  { id: 'dentistry', name: 'Dentistry', slug: 'dentistry' },
  { id: 'orthopedics', name: 'Orthopedics', slug: 'orthopedics' },
  { id: 'ophthalmology', name: 'Ophthalmology', slug: 'ophthalmology' },
  { id: 'neurology', name: 'Neurology', slug: 'neurology' },
  { id: 'general-physician', name: 'General Physician', slug: 'general-physician' },
];

function iconForSpecialization(name = '') {
  return SPECIALIZATION_ICONS.find(([pattern]) => pattern.test(name))?.[1] ?? 'stethoscope';
}

function SectionHeading({ id, eyebrow, title, description, action, align = 'left' }) {
  return (
    <div
      className={`flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between ${
        align === 'center' ? 'sm:flex-col sm:items-center sm:text-center' : ''
      }`}
    >
      <div className={`max-w-2xl ${align === 'center' ? 'sm:mx-auto' : ''}`}>
        {eyebrow ? (
          <span className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-brand-600">
            <span className="h-px w-5 bg-brand-300" />
            {eyebrow}
          </span>
        ) : null}
        <h2
          id={id}
          className="mt-2 text-balance text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl lg:text-[2.1rem]"
        >
          {title}
        </h2>
        {description ? (
          <p className="mt-3 text-pretty text-sm leading-6 text-slate-500 sm:text-base">{description}</p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

function TextLink({ to, children }) {
  return (
    <Link
      to={to}
      className="group inline-flex items-center gap-1.5 rounded-full text-sm font-semibold text-brand-600 transition hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2"
    >
      {children}
      <Icon name="arrowRight" className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

function HeroVisual({ doctor }) {
  const hasDoctor = Boolean(doctor?.id);
  const specialty = doctor?.specializations?.[0]?.specialization?.name ?? 'Verified specialist';
  const rating = Number(doctor?.ratingAvg) || 0;
  const fee = doctor?.consultationFee != null ? formatMoney(doctor.consultationFee, doctor.currency) : null;

  return (
    <div className="relative mx-auto w-full max-w-md lg:max-w-none">
      <div className="pointer-events-none absolute left-1/2 top-1/2 -z-10 aspect-square w-[112%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-brand-100/80" />
      <div className="pointer-events-none absolute left-1/2 top-1/2 -z-10 aspect-square w-[128%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-brand-100/60" />
      <div className="pointer-events-none absolute -right-6 top-10 -z-10 h-48 w-48 rounded-full bg-accent-200/50 blur-3xl sm:h-60 sm:w-60" />
      <div className="pointer-events-none absolute -left-6 bottom-6 -z-10 h-48 w-48 rounded-full bg-brand-200/50 blur-3xl sm:h-60 sm:w-60" />

      <div className="relative overflow-hidden rounded-[2.5rem] border border-white/70 bg-gradient-to-br from-brand-100 via-white to-accent-100 p-3 shadow-lift sm:p-5">
        <div className="pointer-events-none absolute inset-0 bg-hero-grid opacity-30" />
        <div className="pointer-events-none absolute left-1/2 top-4 h-52 w-52 -translate-x-1/2 rounded-full bg-white/70 blur-2xl" />

        <img
          src={careTeam}
          alt="Two verified doctors smiling"
          className="relative z-10 mx-auto mt-2 w-full max-w-[31rem] object-contain drop-shadow-[0_24px_48px_rgba(15,23,42,0.18)]"
        />

        <div className="absolute inset-x-3 bottom-3 z-20 rounded-2xl border border-white/70 bg-white/90 p-2.5 shadow-soft backdrop-blur-xl sm:inset-x-5 sm:bottom-5 sm:p-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-accent-500 text-white shadow-sm">
              <Icon name="calendar" className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-950">
                {hasDoctor ? doctor.fullName : 'Book in minutes'}
              </p>
              <p className="truncate text-xs text-slate-500">
                {hasDoctor ? specialty : 'Real availability, no guesswork'}
              </p>
            </div>
            {fee && hasDoctor ? (
              <div className="hidden shrink-0 text-right sm:block">
                <p className="text-sm font-semibold text-slate-900">{fee}</p>
                <p className="text-[10px] text-slate-500">per visit</p>
              </div>
            ) : null}
            <Link
              to={hasDoctor ? `/doctors/${doctor.id}` : '/doctors'}
              className="inline-flex shrink-0 items-center justify-center rounded-xl bg-slate-950 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2"
            >
              Book
            </Link>
          </div>
        </div>
      </div>

      {rating > 0 ? (
        <div className="absolute -left-5 top-14 hidden animate-float rounded-2xl border border-white bg-white/90 px-3 py-2 shadow-soft backdrop-blur sm:block">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-500">
              <Icon name="star" className="h-4 w-4" />
            </span>
            <div>
              <p className="text-xs font-semibold text-slate-900">
                {rating.toFixed(1)} rating
              </p>
              <p className="text-[10px] text-slate-500">
                {doctor?.ratingCount != null ? `${doctor.ratingCount} reviews` : 'Patient approved'}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      <div className="absolute -right-4 bottom-24 hidden rounded-2xl border border-white bg-white/90 px-3 py-2 shadow-soft backdrop-blur sm:block">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <Icon name="shield" className="h-4 w-4" />
          </span>
          <div>
            <p className="text-xs font-semibold text-slate-900">Verified</p>
            <p className="text-[10px] text-slate-500">Care team approved</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function SpecialtyCard({ item, index }) {
  return (
    <Link
      to={`/doctors?specialization=${encodeURIComponent(item.slug)}`}
      className="group relative flex flex-col gap-4 overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-5 shadow-soft transition duration-200 hover:-translate-y-1 hover:border-brand-200 hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 motion-reduce:hover:translate-y-0"
    >
      <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-brand-50 opacity-0 blur-2xl transition duration-300 group-hover:opacity-100" />
      <div className="relative flex items-center justify-between">
        <span
          className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${
            SPECIALIZATION_ACCENTS[index % SPECIALIZATION_ACCENTS.length]
          } text-white shadow-lg`}
        >
          <Icon name={iconForSpecialization(item.name)} className="h-5 w-5" />
        </span>
        <Icon
          name="arrowRight"
          className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600"
        />
      </div>
      <div className="relative">
        <p className="text-sm font-semibold text-slate-950">{item.name}</p>
        <p className="mt-1 text-xs text-slate-500">Explore specialists</p>
      </div>
    </Link>
  );
}

function DoctorSpotlight({ doctor }) {
  const specialty = doctor.specializations?.[0]?.specialization?.name ?? 'Specialist';
  const rating = Number(doctor.ratingAvg) || 0;
  const fee = formatMoney(doctor.consultationFee, doctor.currency);

  return (
    <Link
      to={`/doctors/${doctor.id}`}
      className="group relative flex h-full flex-col overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-5 shadow-soft transition duration-200 hover:-translate-y-1.5 hover:border-brand-200 hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 motion-reduce:hover:translate-y-0"
    >
      <div className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-brand-50 blur-2xl transition group-hover:bg-brand-100" />

      <div className="relative flex items-start gap-3">
        <DoctorAvatar doctor={doctor} size="md" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h3 className="truncate text-base font-semibold text-slate-950">{doctor.fullName}</h3>
            <Icon name="shield" className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
          </div>
          <p className="truncate text-sm text-slate-500">{specialty}</p>
          {rating > 0 ? <Rating className="mt-1" value={rating} count={doctor.ratingCount} /> : null}
        </div>
      </div>

      <div className="relative mt-4 grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-2xl bg-slate-50 px-3 py-2">
          <p className="text-slate-400">Experience</p>
          <p className="mt-0.5 font-semibold text-slate-800">{doctor.experienceYears ?? 0} yrs</p>
        </div>
        <div className="rounded-2xl bg-slate-50 px-3 py-2">
          <p className="text-slate-400">Consultation</p>
          <p className="mt-0.5 font-semibold text-slate-800">{fee}</p>
        </div>
      </div>

      <div className="relative mt-auto flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
        <span className="inline-flex min-w-0 items-center gap-1.5 text-xs text-slate-500">
          <Icon name="mapPin" className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{doctor.clinicName || doctor.clinicAddress || 'Online & in-person'}</span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-brand-600">
          View profile
          <Icon name="arrowRight" className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
        </span>
      </div>
    </Link>
  );
}

function ClinicCard({ clinic }) {
  const doctorCount = clinic._count?.doctors ?? 0;

  return (
    <Link
      to={`/clinics/${clinic.id}`}
      className="group flex items-center gap-4 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-soft transition duration-200 hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 motion-reduce:hover:translate-y-0"
    >
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-accent-500 text-white shadow-lg">
        <Icon name="building" className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-slate-950">{clinic.name}</p>
        <p className="truncate text-xs text-slate-500">
          {[clinic.address, clinic.city].filter(Boolean).join(' · ') || 'Location details coming soon'}
        </p>
        <p className="mt-1 text-[11px] font-medium text-brand-600">
          {doctorCount} {doctorCount === 1 ? 'specialist' : 'specialists'}
        </p>
      </div>
      <Icon
        name="arrowRight"
        className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600"
      />
    </Link>
  );
}

function TestimonialCard({ testimonial }) {
  return (
    <figure className="flex h-full flex-col rounded-3xl border border-slate-200/80 bg-white p-6 shadow-soft">
      <div className="flex items-center gap-0.5 text-amber-500">
        {Array.from({ length: 5 }).map((_, index) => (
          <Icon key={index} name="star" className="h-4 w-4" />
        ))}
      </div>
      <blockquote className="mt-4 flex-1 text-sm leading-6 text-slate-600">
        &ldquo;{testimonial.quote}&rdquo;
      </blockquote>
      <figcaption className="mt-5 flex items-center gap-3 border-t border-slate-100 pt-4">
        <span
          className={`flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br ${testimonial.accent} text-xs font-bold text-white shadow-sm`}
        >
          {testimonial.initials}
        </span>
        <div>
          <p className="text-sm font-semibold text-slate-900">{testimonial.name}</p>
          <p className="text-xs text-slate-500">{testimonial.role}</p>
        </div>
        <Icon name="check" className="ml-auto h-4 w-4 text-emerald-500" />
      </figcaption>
    </figure>
  );
}

export default function Home() {
  const navigate = useNavigate();
  const [term, setTerm] = useState('');
  const [location, setLocation] = useState('');
  const { data: specializationsResponse } = useGetSpecializationsQuery();
  const { data: featuredResponse } = useSearchDoctorsQuery({ limit: 4, sort: 'rating_desc' });
  const { data: clinicsResponse } = useListClinicsQuery();

  const specializations = unwrap(specializationsResponse) ?? [];
  const clinics = unwrap(clinicsResponse) ?? [];
  const { items: featured } = unwrapList(featuredResponse);

  const availableSpecialties = specializations.length ? specializations : FALLBACK_SPECIALTIES;
  const displaySpecialties = availableSpecialties.slice(0, 8);
  const popularSpecialties = availableSpecialties.slice(0, 4);
  const heroDoctor = featured[0];

  const handleSearch = (event) => {
    event.preventDefault();
    const params = new URLSearchParams();
    const value = term.trim();
    const place = location.trim();
    if (value) params.set('search', value);
    if (place) params.set('location', place);
    navigate(params.toString() ? `/doctors?${params.toString()}` : '/doctors');
  };

  return (
    <div className="overflow-hidden">
      {/* Hero */}
      <section className="relative isolate" aria-labelledby="hero-title">
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-brand-50/90 via-white to-white" />
        <div className="absolute inset-0 -z-10 bg-hero-grid opacity-60" />
        <div className="absolute -left-24 top-8 -z-10 h-72 w-72 rounded-full bg-brand-200/40 blur-3xl" />
        <div className="absolute -right-24 top-0 -z-10 h-80 w-80 rounded-full bg-accent-200/40 blur-3xl" />

        <div
          className={`${CONTAINER} grid items-center gap-12 pb-12 pt-10 sm:pt-14 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10 lg:pb-16 lg:pt-20`}
        >
          <div className="max-w-xl motion-safe:animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-brand-100 bg-white/80 px-3 py-1 text-xs font-medium text-brand-700 shadow-sm backdrop-blur">
              <span className="flex h-2 w-2 rounded-full bg-emerald-500" />
              Trusted care, on your schedule
            </span>

            <h1
              id="hero-title"
              className="mt-6 text-balance text-[2.3rem] font-semibold leading-[1.06] tracking-[-0.03em] text-slate-950 sm:text-5xl lg:text-[3.6rem]"
            >
              Find the right doctor.
              <br className="hidden sm:block" />{' '}
              <span className="text-gradient">Book in minutes.</span>
            </h1>
            <p className="mt-5 max-w-lg text-pretty text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">
              Verified specialists, real availability, and in-person or online consultations — all in
              one seamless place.
            </p>

            <form
              className="mt-8 rounded-2xl border border-slate-200/80 bg-white/90 p-2 shadow-lift backdrop-blur sm:flex sm:items-center"
              onSubmit={handleSearch}
              role="search"
              aria-label="Find a doctor"
            >
              <div className="flex flex-1 items-center gap-3 px-3">
                <Icon name="search" className="h-5 w-5 shrink-0 text-slate-400" />
                <div className="min-w-0 flex-1">
                  <label htmlFor="doctor-search" className="sr-only">
                    Doctor, specialty, or clinic
                  </label>
                  <input
                    id="doctor-search"
                    type="search"
                    value={term}
                    onChange={(event) => setTerm(event.target.value)}
                    placeholder="Doctor, specialty, or clinic"
                    className="h-11 w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
                  />
                </div>
              </div>

              <div className="flex items-center gap-3 border-t border-slate-100 px-3 py-2 sm:border-l sm:border-t-0 sm:py-0">
                <Icon name="mapPin" className="h-5 w-5 shrink-0 text-slate-400" />
                <div className="min-w-0 flex-1 sm:w-32">
                  <label htmlFor="doctor-location" className="sr-only">
                    City or area
                  </label>
                  <input
                    id="doctor-location"
                    type="text"
                    value={location}
                    onChange={(event) => setLocation(event.target.value)}
                    placeholder="City or area"
                    className="h-11 w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
                  />
                </div>
              </div>

              <Button
                type="submit"
                className="mt-2 h-11 w-full rounded-xl px-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 sm:mt-0 sm:w-auto"
              >
                <Icon name="search" className="h-4 w-4 sm:hidden" />
                Search
              </Button>
            </form>

            <div className="mt-5 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-slate-400">Popular:</span>
              {popularSpecialties.map((item) => (
                <Link
                  key={item.id ?? item.name}
                  to={`/doctors?specialization=${encodeURIComponent(item.slug)}`}
                  className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:border-brand-200 hover:bg-brand-50 hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2"
                >
                  {item.name}
                </Link>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-slate-500">
              {CONSULTATION_TYPES.map((item) => (
                <span key={item.label} className="inline-flex items-center gap-1.5">
                  <Icon name={item.icon} className="h-4 w-4 text-brand-500" />
                  {item.label}
                </span>
              ))}
            </div>
          </div>

          <div className="motion-safe:animate-fade-up [animation-delay:120ms]">
            <HeroVisual doctor={heroDoctor} />
          </div>
        </div>

        {/* Highlights */}
        <div className={`${CONTAINER} pb-14 lg:pb-20`}>
          <dl className="grid gap-px overflow-hidden rounded-3xl border border-slate-200/80 bg-slate-200/70 sm:grid-cols-2 lg:grid-cols-4">
            {HIGHLIGHTS.map((point) => (
              <div key={point.title} className="bg-white p-5 sm:p-6">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
                  <Icon name={point.icon} className="h-5 w-5" />
                </span>
                <dt className="mt-4 text-sm font-semibold text-slate-950">{point.title}</dt>
                <dd className="mt-1 text-xs leading-5 text-slate-500">{point.description}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Specializations */}
      <section className={`${CONTAINER} py-16 sm:py-20`} aria-labelledby="specializations-title">
        <SectionHeading
          id="specializations-title"
          eyebrow="Browse by need"
          title="Find care by specialty"
          description="Explore care by specialty and find a doctor who understands exactly what you need."
          action={<TextLink to="/doctors">View all doctors</TextLink>}
        />

        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {displaySpecialties.map((item, index) => (
            <SpecialtyCard key={item.id ?? item.name} item={item} index={index} />
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="relative overflow-hidden bg-slate-50/80 py-16 sm:py-20" aria-labelledby="how-title">
        <div className="pointer-events-none absolute -left-20 top-10 h-64 w-64 rounded-full bg-brand-100/50 blur-3xl" />
        <div className="pointer-events-none absolute -right-20 bottom-0 h-64 w-64 rounded-full bg-accent-100/50 blur-3xl" />
        <div className={`${CONTAINER} relative`}>
          <SectionHeading
            id="how-title"
            eyebrow="Simple by design"
            title="How it works"
            description="From search to consultation, every step is built to feel clear and effortless."
            action={<TextLink to="/doctors">Get started</TextLink>}
          />

          <div className="relative mt-10 grid gap-4 md:grid-cols-3">
            <div className="absolute left-[16%] right-[16%] top-14 hidden h-px bg-gradient-to-r from-brand-200 via-slate-200 to-accent-200 md:block" />
            {STEPS.map((step, index) => (
              <div
                key={step.title}
                className="relative rounded-3xl border border-slate-200/80 bg-white p-6 shadow-soft transition hover:-translate-y-0.5 hover:shadow-lift motion-reduce:hover:translate-y-0"
              >
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${step.accent} text-white shadow-lg`}
                >
                  <Icon name={step.icon} className="h-6 w-6" />
                </div>
                <span className="absolute right-6 top-5 text-4xl font-semibold text-slate-100">
                  0{index + 1}
                </span>
                <h3 className="mt-5 text-lg font-semibold text-slate-950">{step.title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-500">{step.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Featured doctors */}
      {featured.length ? (
        <section className={`${CONTAINER} py-16 sm:py-20`} aria-labelledby="featured-title">
          <SectionHeading
            id="featured-title"
            eyebrow="Top rated"
            title="Meet our top-rated doctors"
            description="Experienced specialists with strong patient feedback, ready to help."
            action={<TextLink to="/doctors?sort=rating_desc">View all</TextLink>}
          />
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {featured.map((doctor) => (
              <DoctorSpotlight key={doctor.id} doctor={doctor} />
            ))}
          </div>
        </section>
      ) : null}

      {/* Clinics */}
      {clinics.length ? (
        <section className="bg-slate-50/80 py-16 sm:py-20" aria-labelledby="clinics-title">
          <div className={CONTAINER}>
            <SectionHeading
              id="clinics-title"
              eyebrow="Near you"
              title="Care at a clinic close to home"
              description="Browse trusted clinics and the specialists who practise there."
              action={<TextLink to="/clinics">View all clinics</TextLink>}
            />
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {clinics.slice(0, 3).map((clinic) => (
                <ClinicCard key={clinic.id} clinic={clinic} />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* Why choose us */}
      <section className={`${CONTAINER} py-16 sm:py-20`} aria-labelledby="why-title">
        <SectionHeading
          id="why-title"
          eyebrow="Why patients choose us"
          title="Care that feels effortless"
          description="Thoughtful tools and verified specialists make every part of your care experience feel simpler."
        />

        <div className="mt-10 grid gap-4 lg:grid-cols-[1.05fr_0.95fr] lg:items-stretch">
          <div className="relative overflow-hidden rounded-4xl bg-gradient-to-br from-slate-950 via-brand-900 to-slate-950 p-8 text-white shadow-lift sm:p-10">
            <div className="pointer-events-none absolute inset-0 bg-auth-grid opacity-20" />
            <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-brand-500/30 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-20 -left-10 h-56 w-56 rounded-full bg-accent-500/20 blur-3xl" />

            <p className="relative text-xs font-semibold uppercase tracking-[0.2em] text-brand-200">
              A better care experience
            </p>
            <h3 className="relative mt-3 max-w-md text-balance text-2xl font-semibold tracking-tight sm:text-3xl">
              One place for every step of your care.
            </h3>
            <p className="relative mt-3 max-w-md text-sm leading-7 text-slate-300">
              From your first search to follow-up care, keep appointments, prescriptions, and records
              together.
            </p>

            <ul className="relative mt-8 space-y-4">
              {[
                'Book in-person or online consultations',
                'Track appointments and reminders',
                'Access prescriptions and medical records',
                'Use secure, role-based access every time',
              ].map((item) => (
                <li key={item} className="flex items-start gap-3 text-sm text-slate-200">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-400/15 text-emerald-300">
                    <Icon name="check" className="h-3.5 w-3.5" />
                  </span>
                  {item}
                </li>
              ))}
            </ul>

            <div className="relative mt-8 flex flex-wrap gap-3">
              <Link
                to="/doctors"
                className="inline-flex items-center justify-center rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
              >
                Find a doctor
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center justify-center rounded-xl border border-white/20 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
              >
                Create account
              </Link>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {FEATURES.map((feature) => (
              <div
                key={feature.title}
                className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-soft transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-lift motion-reduce:hover:translate-y-0"
              >
                <span className={`flex h-10 w-10 items-center justify-center rounded-2xl ${feature.tone}`}>
                  <Icon name={feature.icon} className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-sm font-semibold text-slate-950">{feature.title}</h3>
                <p className="mt-1 text-xs leading-5 text-slate-500">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="bg-slate-50/80 py-16 sm:py-20" aria-labelledby="testimonials-title">
        <div className={CONTAINER}>
          <SectionHeading
            id="testimonials-title"
            eyebrow="Loved by patients"
            title="Care people are happy to recommend"
            description="Real experiences from patients who found the right specialist and booked with confidence."
            align="center"
          />
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {TESTIMONIALS.map((testimonial) => (
              <TestimonialCard key={testimonial.name} testimonial={testimonial} />
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className={`${CONTAINER} py-16 sm:py-20`} aria-labelledby="faq-title">
        <div className="grid gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-12">
          <div className="lg:sticky lg:top-24 lg:self-start">
            <SectionHeading
              id="faq-title"
              eyebrow="Good to know"
              title="Frequently asked questions"
              description="Everything you need to book with confidence."
            />
            <div className="mt-6 rounded-3xl border border-slate-200/80 bg-slate-50 p-5">
              <p className="text-sm font-semibold text-slate-950">Still have questions?</p>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                Browse doctors and clinics, or create an account to get started.
              </p>
              <div className="mt-3">
                <TextLink to="/register">Create a free account</TextLink>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {FAQS.map((faq) => (
              <details
                key={faq.question}
                className="group rounded-2xl border border-slate-200/80 bg-white p-5 shadow-soft transition open:border-brand-200 open:shadow-lift"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-lg text-sm font-semibold text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 [&::-webkit-details-marker]:hidden">
                  {faq.question}
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-50 text-slate-500 transition group-open:rotate-45 group-open:bg-brand-50 group-open:text-brand-600">
                    <Icon name="plus" className="h-4 w-4" />
                  </span>
                </summary>
                <p className="mt-3 text-sm leading-6 text-slate-500">{faq.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className={`${CONTAINER} pb-16 pt-2 sm:pb-20`} aria-labelledby="cta-title">
        <div className="relative overflow-hidden rounded-4xl bg-gradient-to-br from-brand-600 via-brand-600 to-accent-600 px-6 py-12 text-center shadow-lift sm:px-12 sm:py-16">
          <div className="pointer-events-none absolute inset-0 bg-auth-grid opacity-25" />
          <div className="pointer-events-none absolute -left-16 -top-16 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-20 -right-10 h-64 w-64 rounded-full bg-white/10 blur-2xl" />

          <h2
            id="cta-title"
            className="relative text-balance text-3xl font-semibold tracking-tight text-white sm:text-4xl"
          >
            Your health can&rsquo;t wait.
          </h2>
          <p className="relative mx-auto mt-3 max-w-xl text-pretty text-sm leading-7 text-brand-50 sm:text-base">
            Find a verified specialist and book your next appointment in minutes.
          </p>
          <div className="relative mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link
              to="/doctors"
              className="inline-flex items-center justify-center rounded-xl bg-white px-5 py-3 text-sm font-semibold text-brand-700 shadow-sm transition hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-brand-600"
            >
              Find a doctor
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center justify-center rounded-xl border border-white/30 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-brand-600"
            >
              Create free account
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
