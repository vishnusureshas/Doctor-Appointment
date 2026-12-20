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
    accent: 'from-brand-600 via-sky-500 to-cyan-400',
  },
  {
    title: 'Book',
    description: 'Choose a time that works for you and confirm your appointment in a few taps.',
    icon: 'calendar',
    accent: 'from-teal-500 via-accent-500 to-emerald-400',
  },
  {
    title: 'Consult',
    description: 'Meet your doctor in person, by video, or over the phone and get the care you need.',
    icon: 'video',
    accent: 'from-violet-600 via-indigo-500 to-fuchsia-400',
  },
];

const FEATURES = [
  {
    title: 'Verified specialists',
    description: 'Every doctor is reviewed before they can receive bookings.',
    icon: 'shield',
    tone: 'bg-gradient-to-br from-emerald-50 to-teal-50 text-emerald-600 ring-1 ring-emerald-100',
  },
  {
    title: 'Flexible consultations',
    description: 'Book in-person, video, or phone appointments around your day.',
    icon: 'video',
    tone: 'bg-gradient-to-br from-brand-50 to-sky-50 text-brand-600 ring-1 ring-brand-100',
  },
  {
    title: 'Records in one place',
    description: 'Keep prescriptions, notes, and appointment history within reach.',
    icon: 'file',
    tone: 'bg-gradient-to-br from-violet-50 to-fuchsia-50 text-violet-600 ring-1 ring-violet-100',
  },
  {
    title: 'Simple, secure payments',
    description: 'Pay online with clear pricing and protected checkout.',
    icon: 'creditCard',
    tone: 'bg-gradient-to-br from-amber-50 to-orange-50 text-amber-600 ring-1 ring-amber-100',
  },
];

const HIGHLIGHTS = [
  { icon: 'shield', title: 'Verified specialists', description: 'Reviewed before they can accept bookings.' },
  { icon: 'calendar', title: 'Same-day care', description: 'Find a slot that fits your schedule.' },
  { icon: 'lock', title: 'Private by default', description: 'Your records stay secure and access-controlled.' },
  { icon: 'creditCard', title: 'Clear pricing', description: 'Know the cost before you confirm.' },
];

const HIGHLIGHT_TONES = [
  'bg-brand-50 text-brand-600 ring-brand-100',
  'bg-teal-50 text-teal-600 ring-teal-100',
  'bg-violet-50 text-violet-600 ring-violet-100',
  'bg-amber-50 text-amber-600 ring-amber-100',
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
    accent: 'from-brand-500 via-sky-500 to-cyan-400',
  },
  {
    quote:
      'I could compare specialists by experience and fee before choosing. No surprises, no guesswork.',
    name: 'Daniel M.',
    role: 'Patient',
    initials: 'DM',
    accent: 'from-teal-500 via-accent-500 to-emerald-400',
  },
  {
    quote:
      'Prescriptions and notes live in one place, so follow-ups are simple. This is how care should feel.',
    name: 'Anita R.',
    role: 'Patient',
    initials: 'AR',
    accent: 'from-violet-500 via-indigo-500 to-fuchsia-400',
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
  'from-brand-600 via-sky-500 to-cyan-400',
  'from-teal-500 via-emerald-500 to-cyan-500',
  'from-violet-600 via-indigo-500 to-blue-500',
  'from-amber-500 via-orange-400 to-rose-400',
  'from-rose-500 via-pink-500 to-fuchsia-500',
  'from-sky-500 via-blue-500 to-indigo-500',
  'from-emerald-500 via-teal-400 to-cyan-500',
  'from-indigo-500 via-violet-500 to-fuchsia-500',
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
      className={`flex flex-col gap-5 ${
        align === 'center'
          ? 'items-center text-center'
          : 'sm:flex-row sm:items-end sm:justify-between'
      }`}
    >
      <div className={`max-w-2xl ${align === 'center' ? 'mx-auto' : ''}`}>
        {eyebrow ? (
          <span className="inline-flex items-center gap-2 rounded-full border border-white/90 bg-white/70 px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.22em] text-brand-700 shadow-[0_12px_32px_-22px_rgba(37,99,235,0.55)] ring-1 ring-brand-100/70 backdrop-blur-xl">
            <span className="h-1.5 w-1.5 rounded-full bg-gradient-to-r from-brand-500 to-accent-500 shadow-[0_0_10px_rgba(16,185,129,0.75)]" />
            {eyebrow}
          </span>
        ) : null}
        <h2
          id={id}
          className="mt-4 text-balance font-display text-3xl font-bold leading-[1.1] tracking-[-0.035em] text-slate-950 sm:text-4xl lg:text-[2.65rem]"
        >
          {title}
        </h2>
        {description ? (
          <p className="mt-4 text-pretty text-[15px] leading-7 text-slate-500 sm:text-base">{description}</p>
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
      className="group inline-flex items-center gap-2 rounded-full border border-white/90 bg-white/75 px-4 py-2 text-sm font-semibold text-brand-700 shadow-[0_14px_34px_-22px_rgba(37,99,235,0.55)] ring-1 ring-brand-100/50 backdrop-blur-xl transition duration-300 hover:-translate-y-0.5 hover:border-brand-200 hover:bg-white hover:shadow-[0_18px_40px_-20px_rgba(37,99,235,0.55)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2"
    >
      {children}
      <Icon name="arrowRight" className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5" />
    </Link>
  );
}

function HeroVisual({ doctor }) {
  const hasDoctor = Boolean(doctor?.id);
  const specialty = doctor?.specializations?.[0]?.specialization?.name ?? 'Verified specialist';
  const rating = Number(doctor?.ratingAvg) || 0;
  const fee = doctor?.consultationFee != null ? formatMoney(doctor.consultationFee, doctor.currency) : null;

  return (
    <div className="relative mx-auto w-full max-w-[540px] lg:max-w-none">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-8 -z-10 rounded-[48px] bg-gradient-to-br from-brand-200/45 via-white/0 to-accent-200/45 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 -z-10 aspect-square w-[114%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/80 shadow-[0_0_80px_-20px_rgba(37,99,235,0.25)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 -z-10 aspect-square w-[130%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-brand-200/50"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-8 top-8 -z-10 h-56 w-56 rounded-full bg-teal-300/35 blur-3xl sm:h-64 sm:w-64"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-8 bottom-4 -z-10 h-56 w-56 rounded-full bg-brand-300/35 blur-3xl sm:h-64 sm:w-64"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-8 right-1/4 -z-10 h-40 w-40 rounded-full bg-violet-300/25 blur-3xl"
      />

      <div className="relative overflow-hidden rounded-[38px] border border-white/80 bg-white/50 p-3 shadow-[0_44px_110px_-42px_rgba(37,99,235,0.45),0_14px_34px_-22px_rgba(13,148,136,0.3),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-2xl sm:p-5">
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/75 via-transparent to-teal-100/35" />

        <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#e8f4ff] via-[#f7fcff] to-[#e4fbf5] px-4 pb-16 pt-8 ring-1 ring-white/80 sm:px-6 sm:pb-20 sm:pt-10">
          <div className="pointer-events-none absolute inset-0 bg-hero-grid opacity-35" />
          <div className="pointer-events-none absolute -left-12 top-8 h-40 w-40 rounded-full bg-white/70 blur-2xl" />
          <div className="pointer-events-none absolute -right-10 bottom-10 h-48 w-48 rounded-full bg-teal-200/50 blur-3xl" />
          <div className="pointer-events-none absolute left-1/2 top-6 h-44 w-44 -translate-x-1/2 rounded-full bg-white/80 blur-2xl" />

          <img
            src={careTeam}
            alt="Two verified doctors smiling"
            className="relative z-10 mx-auto mt-2 w-full max-w-[31rem] object-contain drop-shadow-[0_32px_55px_rgba(15,23,42,0.18)]"
          />

          <div className="absolute inset-x-3 bottom-3 z-20 rounded-[22px] border border-white/90 bg-white/80 p-3 shadow-[0_26px_64px_-28px_rgba(15,23,42,0.45),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-2xl sm:inset-x-5 sm:bottom-5 sm:p-4">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-600 via-sky-500 to-teal-400 text-white shadow-[0_14px_28px_-10px_rgba(37,99,235,0.65)] ring-4 ring-white/60">
                <Icon name="calendar" className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-sm font-bold text-slate-950">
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
                className="inline-flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-brand-600 to-teal-500 px-4 py-2.5 text-xs font-bold text-white shadow-[0_12px_24px_-12px_rgba(37,99,235,0.7)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_16px_30px_-12px_rgba(37,99,235,0.7)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2"
              >
                Book
              </Link>
            </div>
          </div>
        </div>
      </div>

      {rating > 0 ? (
        <div className="absolute -left-5 top-14 hidden animate-float rounded-2xl border border-white/90 bg-white/80 px-3.5 py-2.5 shadow-[0_24px_56px_-24px_rgba(30,64,175,0.4)] backdrop-blur-2xl sm:block">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-50 to-orange-50 text-amber-500 ring-1 ring-amber-100">
              <Icon name="star" className="h-4 w-4" />
            </span>
            <div>
              <p className="text-xs font-bold text-slate-900">
                {rating.toFixed(1)} rating
              </p>
              <p className="text-[10px] text-slate-500">
                {doctor?.ratingCount != null ? `${doctor.ratingCount} reviews` : 'Patient approved'}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      <div className="absolute -right-4 bottom-28 hidden animate-float rounded-2xl border border-white/90 bg-white/80 px-3.5 py-2.5 shadow-[0_24px_56px_-24px_rgba(13,148,136,0.42)] backdrop-blur-2xl [animation-delay:700ms] sm:block">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-50 to-teal-50 text-emerald-600 ring-1 ring-emerald-100">
            <Icon name="shield" className="h-4 w-4" />
          </span>
          <div>
            <p className="text-xs font-bold text-slate-900">Verified</p>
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
      className="group relative flex flex-col gap-5 overflow-hidden rounded-[28px] border border-white/85 bg-white/70 p-5 shadow-[0_22px_55px_-34px_rgba(30,64,175,0.4),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-xl transition duration-300 hover:-translate-y-1.5 hover:border-brand-200/80 hover:bg-white hover:shadow-[0_32px_70px_-30px_rgba(37,99,235,0.42)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 motion-reduce:hover:translate-y-0"
    >
      <div className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-gradient-to-br from-brand-100 via-sky-100 to-teal-100 opacity-60 blur-2xl transition duration-500 group-hover:opacity-100" />
      <div className="relative flex items-center justify-between">
        <span
          className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${
            SPECIALIZATION_ACCENTS[index % SPECIALIZATION_ACCENTS.length]
          } text-white shadow-[0_16px_30px_-12px_rgba(37,99,235,0.6)] ring-4 ring-white/70 transition duration-300 group-hover:scale-105 group-hover:rotate-[-3deg]`}
        >
          <Icon name={iconForSpecialization(item.name)} className="h-5 w-5" />
        </span>
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/80 text-slate-400 ring-1 ring-slate-100/80 transition duration-300 group-hover:bg-brand-50 group-hover:text-brand-600 group-hover:ring-brand-100">
          <Icon name="arrowRight" className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5" />
        </span>
      </div>
      <div className="relative">
        <p className="font-display text-[15px] font-bold tracking-[-0.01em] text-slate-950">{item.name}</p>
        <p className="mt-1.5 text-xs text-slate-500">Explore specialists</p>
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
      className="group relative flex h-full flex-col overflow-hidden rounded-[30px] border border-white/85 bg-white/75 p-5 shadow-[0_24px_60px_-36px_rgba(30,64,175,0.42),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-xl transition duration-300 hover:-translate-y-1.5 hover:border-brand-200/80 hover:bg-white hover:shadow-[0_34px_80px_-34px_rgba(37,99,235,0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 motion-reduce:hover:translate-y-0"
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-br from-brand-50/90 via-sky-50/60 to-teal-50/70" />
      <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-brand-100/60 blur-2xl transition duration-500 group-hover:bg-brand-200/60" />

      <div className="relative flex items-start gap-3.5">
        <div className="rounded-full bg-gradient-to-br from-brand-500 via-sky-400 to-teal-400 p-[2px] shadow-[0_14px_28px_-14px_rgba(37,99,235,0.55)] ring-4 ring-white/70">
          <div className="rounded-full bg-white p-0.5">
            <DoctorAvatar doctor={doctor} size="md" />
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h3 className="truncate font-display text-base font-bold tracking-[-0.01em] text-slate-950">
              {doctor.fullName}
            </h3>
            <Icon name="shield" className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
          </div>
          <p className="truncate text-sm text-slate-500">{specialty}</p>
          {rating > 0 ? <Rating className="mt-1" value={rating} count={doctor.ratingCount} /> : null}
        </div>
      </div>

      <div className="relative mt-5 grid grid-cols-2 gap-2.5 text-xs">
        <div className="rounded-2xl border border-white/80 bg-gradient-to-br from-slate-50/90 to-blue-50/70 px-3.5 py-2.5">
          <p className="text-slate-400">Experience</p>
          <p className="mt-1 font-semibold text-slate-800">{doctor.experienceYears ?? 0} yrs</p>
        </div>
        <div className="rounded-2xl border border-white/80 bg-gradient-to-br from-slate-50/90 to-teal-50/70 px-3.5 py-2.5">
          <p className="text-slate-400">Consultation</p>
          <p className="mt-1 font-semibold text-slate-800">{fee}</p>
        </div>
      </div>

      <div className="relative mt-auto flex items-center justify-between gap-3 border-t border-white/90 pt-4">
        <span className="inline-flex min-w-0 items-center gap-1.5 text-xs text-slate-500">
          <Icon name="mapPin" className="h-3.5 w-3.5 shrink-0 text-brand-500" />
          <span className="truncate">{doctor.clinicName || doctor.clinicAddress || 'Online & in-person'}</span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-brand-600">
          View profile
          <Icon name="arrowRight" className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5" />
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
      className="group relative flex items-center gap-4 overflow-hidden rounded-[28px] border border-white/85 bg-white/75 p-5 shadow-[0_24px_60px_-36px_rgba(13,148,136,0.4),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-xl transition duration-300 hover:-translate-y-1 hover:border-teal-200/80 hover:bg-white hover:shadow-[0_32px_72px_-32px_rgba(13,148,136,0.42)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 motion-reduce:hover:translate-y-0"
    >
      <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-teal-100/60 blur-2xl transition duration-500 group-hover:bg-teal-200/60" />
      <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-600 via-sky-500 to-teal-400 text-white shadow-[0_16px_32px_-14px_rgba(13,148,136,0.6)] ring-4 ring-white/70 transition duration-300 group-hover:scale-105">
        <Icon name="building" className="h-5 w-5" />
      </span>
      <div className="relative min-w-0 flex-1">
        <p className="truncate font-display text-sm font-bold tracking-[-0.01em] text-slate-950">{clinic.name}</p>
        <p className="truncate text-xs text-slate-500">
          {[clinic.address, clinic.city].filter(Boolean).join(' · ') || 'Location details coming soon'}
        </p>
        <p className="mt-1.5 text-[11px] font-semibold text-teal-600">
          {doctorCount} {doctorCount === 1 ? 'specialist' : 'specialists'}
        </p>
      </div>
      <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/80 text-slate-400 ring-1 ring-slate-100/80 transition duration-300 group-hover:bg-teal-50 group-hover:text-teal-600 group-hover:ring-teal-100">
        <Icon
          name="arrowRight"
          className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5"
        />
      </span>
    </Link>
  );
}

function TestimonialCard({ testimonial }) {
  return (
    <figure className="group relative flex h-full flex-col overflow-hidden rounded-[30px] border border-white/85 bg-white/75 p-7 shadow-[0_24px_60px_-36px_rgba(30,64,175,0.38),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-xl transition duration-300 hover:-translate-y-1 hover:bg-white hover:shadow-[0_32px_74px_-34px_rgba(37,99,235,0.4)] motion-reduce:hover:translate-y-0">
      <div className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-gradient-to-br from-amber-100/70 to-orange-50/0 blur-2xl" />
      <div className="flex items-center gap-0.5 text-amber-500">
        {Array.from({ length: 5 }).map((_, index) => (
          <Icon key={index} name="star" className="h-4 w-4" />
        ))}
      </div>
      <blockquote className="relative mt-4 flex-1 text-[15px] leading-7 text-slate-600">
        &ldquo;{testimonial.quote}&rdquo;
      </blockquote>
      <figcaption className="relative mt-6 flex items-center gap-3 border-t border-white/90 pt-5">
        <span
          className={`flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br ${testimonial.accent} text-xs font-bold text-white shadow-[0_12px_26px_-12px_rgba(37,99,235,0.6)] ring-4 ring-white/70`}
        >
          {testimonial.initials}
        </span>
        <div>
          <p className="text-sm font-bold text-slate-900">{testimonial.name}</p>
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
    <div className="relative overflow-hidden bg-[#f7fbff] font-sans text-slate-900">
      {/* Hero */}
      <section className="relative isolate" aria-labelledby="hero-title">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-home-hero" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-20 overflow-hidden">
          <div className="absolute inset-0 bg-hero-grid opacity-40" />
          <div className="absolute -left-32 top-0 h-96 w-96 rounded-full bg-brand-300/25 blur-3xl" />
          <div className="absolute -right-24 top-8 h-[28rem] w-[28rem] rounded-full bg-teal-300/25 blur-3xl" />
          <div className="absolute left-1/3 top-1/2 h-72 w-72 rounded-full bg-violet-300/15 blur-3xl" />
        </div>

        <div
          className={`${CONTAINER} grid items-center gap-14 pb-20 pt-14 sm:pt-20 lg:grid-cols-[1.02fr_0.98fr] lg:gap-12 lg:pb-28 lg:pt-24`}
        >
          <div className="max-w-xl motion-safe:animate-fade-up">
            <span className="inline-flex items-center gap-2.5 rounded-full border border-white/90 bg-white/70 px-4 py-2 text-xs font-semibold text-slate-700 shadow-[0_16px_40px_-26px_rgba(37,99,235,0.55)] ring-1 ring-white/80 backdrop-blur-xl">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-pulse-ring rounded-full bg-emerald-400" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.8)]" />
              </span>
              Trusted care, on your schedule
            </span>

            <h1
              id="hero-title"
              className="mt-7 text-balance font-display text-[2.7rem] font-extrabold leading-[0.98] tracking-[-0.05em] text-slate-950 sm:text-6xl lg:text-[4.15rem]"
            >
              Find the right doctor.
              <br className="hidden sm:block" />{' '}
              <span className="bg-gradient-to-r from-brand-600 via-sky-500 to-accent-500 bg-clip-text text-transparent drop-shadow-[0_8px_24px_rgba(37,99,235,0.12)]">
                Book in minutes.
              </span>
            </h1>
            <p className="mt-6 max-w-lg text-pretty text-base leading-8 text-slate-600 sm:text-lg">
              Verified specialists, real availability, and in-person or online consultations — all in
              one seamless place.
            </p>

            <form
              className="group mt-9 rounded-[26px] border border-white/90 bg-white/75 p-2 shadow-[0_30px_80px_-32px_rgba(37,99,235,0.35),inset_0_1px_0_rgba(255,255,255,0.95)] ring-1 ring-white/70 backdrop-blur-2xl transition duration-300 focus-within:border-brand-200 focus-within:shadow-[0_34px_90px_-30px_rgba(37,99,235,0.45)] sm:flex sm:items-center"
              onSubmit={handleSearch}
              role="search"
              aria-label="Find a doctor"
            >
              <div className="flex flex-1 items-center gap-3 px-2 py-0.5 sm:py-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100/80">
                  <Icon name="search" className="h-5 w-5" />
                </span>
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
                    className="h-12 w-full bg-transparent text-sm font-medium text-slate-900 outline-none placeholder:text-slate-400"
                  />
                </div>
              </div>

              <div className="flex items-center gap-3 border-t border-white/80 px-2 py-0.5 sm:border-l sm:border-t-0 sm:py-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-600 ring-1 ring-teal-100/80">
                  <Icon name="mapPin" className="h-5 w-5" />
                </span>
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
                    className="h-12 w-full bg-transparent text-sm font-medium text-slate-900 outline-none placeholder:text-slate-400"
                  />
                </div>
              </div>

              <Button
                type="submit"
                className="mt-2 h-12 w-full bg-gradient-to-r from-brand-600 via-brand-500 to-teal-500 px-7 shadow-[0_18px_40px_-16px_rgba(37,99,235,0.65)] transition duration-300 hover:-translate-y-0.5 hover:bg-brand-600 hover:shadow-[0_24px_48px_-16px_rgba(37,99,235,0.7)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 active:translate-y-0 sm:mt-0 sm:w-auto"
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
                  className="rounded-full border border-white/90 bg-white/65 px-3.5 py-2 text-xs font-semibold text-slate-600 shadow-sm backdrop-blur-xl transition duration-300 hover:-translate-y-0.5 hover:border-brand-200 hover:bg-white hover:text-brand-700 hover:shadow-[0_14px_30px_-18px_rgba(37,99,235,0.5)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2"
                >
                  {item.name}
                </Link>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold text-slate-500">
              {CONSULTATION_TYPES.map((item) => (
                <span key={item.label} className="inline-flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/70 text-brand-500 ring-1 ring-white/90 backdrop-blur">
                    <Icon name={item.icon} className="h-3.5 w-3.5" />
                  </span>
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
        <div className={`${CONTAINER} relative pb-16 lg:pb-20`}>
          <dl className="grid gap-px overflow-hidden rounded-[32px] border border-white/85 bg-white/65 shadow-[0_30px_80px_-42px_rgba(30,64,175,0.4)] backdrop-blur-2xl sm:grid-cols-2 lg:grid-cols-4">
            {HIGHLIGHTS.map((point, index) => (
              <div key={point.title} className="group bg-white/80 p-5 backdrop-blur transition duration-300 hover:bg-white sm:p-6">
                <span
                  className={`flex h-11 w-11 items-center justify-center rounded-2xl ring-1 transition duration-300 group-hover:scale-105 ${
                    HIGHLIGHT_TONES[index % HIGHLIGHT_TONES.length]
                  }`}
                >
                  <Icon name={point.icon} className="h-5 w-5" />
                </span>
                <dt className="mt-4 font-display text-sm font-bold text-slate-950">{point.title}</dt>
                <dd className="mt-1.5 text-xs leading-5 text-slate-500">{point.description}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Specializations */}
      <section className={`${CONTAINER} relative isolate py-20 sm:py-24`} aria-labelledby="specializations-title">
        <div aria-hidden="true" className="pointer-events-none absolute -right-20 top-10 -z-10 h-64 w-64 rounded-full bg-teal-200/30 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -left-16 bottom-0 -z-10 h-56 w-56 rounded-full bg-violet-200/20 blur-3xl" />
        <SectionHeading
          id="specializations-title"
          eyebrow="Browse by need"
          title="Find care by specialty"
          description="Explore care by specialty and find a doctor who understands exactly what you need."
          action={<TextLink to="/doctors">View all doctors</TextLink>}
        />

        <div className="mt-10 grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {displaySpecialties.map((item, index) => (
            <SpecialtyCard key={item.id ?? item.name} item={item} index={index} />
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="relative overflow-hidden bg-home-teal py-20 sm:py-24" aria-labelledby="how-title">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-hero-grid opacity-25" />
        <div aria-hidden="true" className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-brand-200/40 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 bottom-0 h-72 w-72 rounded-full bg-teal-200/40 blur-3xl" />
        <div className={`${CONTAINER} relative`}>
          <SectionHeading
            id="how-title"
            eyebrow="Simple by design"
            title="How it works"
            description="From search to consultation, every step is built to feel clear and effortless."
            action={<TextLink to="/doctors">Get started</TextLink>}
          />

          <div className="relative mt-12 grid gap-5 md:grid-cols-3">
            <div aria-hidden="true" className="absolute left-[16%] right-[16%] top-16 hidden h-px bg-gradient-to-r from-brand-300/70 via-slate-200/80 to-teal-300/70 md:block" />
            {STEPS.map((step, index) => (
              <div
                key={step.title}
                className="group relative rounded-[30px] border border-white/85 bg-white/75 p-7 shadow-[0_26px_64px_-38px_rgba(30,64,175,0.42),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-xl transition duration-300 hover:-translate-y-1.5 hover:bg-white hover:shadow-[0_34px_80px_-36px_rgba(37,99,235,0.42)] motion-reduce:hover:translate-y-0"
              >
                <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-gradient-to-br from-brand-100/70 to-teal-100/70 opacity-0 blur-2xl transition duration-500 group-hover:opacity-100" />
                <div
                  className={`relative flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${step.accent} text-white shadow-[0_16px_32px_-12px_rgba(37,99,235,0.55)] ring-4 ring-white/70 transition duration-300 group-hover:scale-105`}
                >
                  <Icon name={step.icon} className="h-6 w-6" />
                </div>
                <span className="absolute right-7 top-6 font-display text-4xl font-extrabold tracking-tighter text-slate-100">
                  0{index + 1}
                </span>
                <h3 className="relative mt-6 font-display text-lg font-bold tracking-[-0.02em] text-slate-950">
                  {step.title}
                </h3>
                <p className="relative mt-2.5 text-sm leading-6 text-slate-500">{step.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Featured doctors */}
      {featured.length ? (
        <section className={`${CONTAINER} relative isolate py-20 sm:py-24`} aria-labelledby="featured-title">
          <div aria-hidden="true" className="pointer-events-none absolute -left-20 top-20 -z-10 h-64 w-64 rounded-full bg-brand-200/25 blur-3xl" />
          <div aria-hidden="true" className="pointer-events-none absolute -right-16 bottom-10 -z-10 h-56 w-56 rounded-full bg-violet-200/20 blur-3xl" />
          <SectionHeading
            id="featured-title"
            eyebrow="Top rated"
            title="Meet our top-rated doctors"
            description="Experienced specialists with strong patient feedback, ready to help."
            action={<TextLink to="/doctors?sort=rating_desc">View all</TextLink>}
          />
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {featured.map((doctor) => (
              <DoctorSpotlight key={doctor.id} doctor={doctor} />
            ))}
          </div>
        </section>
      ) : null}

      {/* Clinics */}
      {clinics.length ? (
        <section className="relative overflow-hidden bg-home-soft py-20 sm:py-24" aria-labelledby="clinics-title">
          <div aria-hidden="true" className="pointer-events-none absolute -left-20 top-10 h-64 w-64 rounded-full bg-teal-200/35 blur-3xl" />
          <div aria-hidden="true" className="pointer-events-none absolute -right-20 bottom-0 h-64 w-64 rounded-full bg-brand-200/30 blur-3xl" />
          <div className={`${CONTAINER} relative`}>
            <SectionHeading
              id="clinics-title"
              eyebrow="Near you"
              title="Care at a clinic close to home"
              description="Browse trusted clinics and the specialists who practise there."
              action={<TextLink to="/clinics">View all clinics</TextLink>}
            />
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {clinics.slice(0, 3).map((clinic) => (
                <ClinicCard key={clinic.id} clinic={clinic} />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* Why choose us */}
      <section className={`${CONTAINER} relative isolate py-20 sm:py-24`} aria-labelledby="why-title">
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 top-8 -z-10 h-64 w-64 rounded-full bg-teal-200/25 blur-3xl" />
        <SectionHeading
          id="why-title"
          eyebrow="Why patients choose us"
          title="Care that feels effortless"
          description="Thoughtful tools and verified specialists make every part of your care experience feel simpler."
        />

        <div className="mt-12 grid gap-5 lg:grid-cols-[1.05fr_0.95fr] lg:items-stretch">
          <div className="relative overflow-hidden rounded-[36px] bg-[linear-gradient(135deg,#071b3f_0%,#0b2f66_46%,#0f4c5c_100%)] p-8 text-white shadow-[0_40px_100px_-42px_rgba(11,47,102,0.75)] ring-1 ring-white/10 sm:p-10">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-auth-grid opacity-25" />
            <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-sky-400/30 blur-3xl" />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 -left-14 h-64 w-64 rounded-full bg-teal-400/25 blur-3xl" />
            <div aria-hidden="true" className="pointer-events-none absolute right-1/3 bottom-0 h-40 w-40 rounded-full bg-violet-400/20 blur-3xl" />
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/50 to-transparent" />

            <p className="relative inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.22em] text-brand-100 backdrop-blur">
              A better care experience
            </p>
            <h3 className="relative mt-4 max-w-md text-balance font-display text-2xl font-bold leading-tight tracking-[-0.03em] sm:text-[2rem]">
              One place for every step of your care.
            </h3>
            <p className="relative mt-4 max-w-md text-sm leading-7 text-slate-300">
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
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-300/25">
                    <Icon name="check" className="h-3.5 w-3.5" />
                  </span>
                  {item}
                </li>
              ))}
            </ul>

            <div className="relative mt-9 flex flex-wrap gap-3">
              <Link
                to="/doctors"
                className="inline-flex items-center justify-center rounded-xl bg-white px-5 py-3 text-sm font-bold text-slate-950 shadow-[0_16px_36px_-16px_rgba(255,255,255,0.55)] transition duration-300 hover:-translate-y-0.5 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
              >
                Find a doctor
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center justify-center rounded-xl border border-white/20 bg-white/10 px-5 py-3 text-sm font-bold text-white backdrop-blur transition duration-300 hover:-translate-y-0.5 hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
              >
                Create account
              </Link>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {FEATURES.map((feature) => (
              <div
                key={feature.title}
                className="group rounded-[28px] border border-white/85 bg-white/75 p-6 shadow-[0_24px_58px_-38px_rgba(30,64,175,0.4),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-xl transition duration-300 hover:-translate-y-1 hover:border-brand-200/70 hover:bg-white hover:shadow-[0_30px_68px_-34px_rgba(37,99,235,0.4)] motion-reduce:hover:translate-y-0"
              >
                <span className={`flex h-11 w-11 items-center justify-center rounded-2xl transition duration-300 group-hover:scale-105 ${feature.tone}`}>
                  <Icon name={feature.icon} className="h-5 w-5" />
                </span>
                <h3 className="mt-5 font-display text-sm font-bold text-slate-950">{feature.title}</h3>
                <p className="mt-1.5 text-xs leading-5 text-slate-500">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="relative overflow-hidden bg-home-soft py-20 sm:py-24" aria-labelledby="testimonials-title">
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 top-10 h-72 w-72 rounded-full bg-teal-200/35 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -left-24 bottom-0 h-72 w-72 rounded-full bg-violet-200/25 blur-3xl" />
        <div className={`${CONTAINER} relative`}>
          <SectionHeading
            id="testimonials-title"
            eyebrow="Loved by patients"
            title="Care people are happy to recommend"
            description="Real experiences from patients who found the right specialist and booked with confidence."
            align="center"
          />
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {TESTIMONIALS.map((testimonial) => (
              <TestimonialCard key={testimonial.name} testimonial={testimonial} />
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className={`${CONTAINER} relative isolate py-20 sm:py-24`} aria-labelledby="faq-title">
        <div aria-hidden="true" className="pointer-events-none absolute -left-16 top-16 -z-10 h-56 w-56 rounded-full bg-brand-200/25 blur-3xl" />
        <div className="grid gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-12">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <SectionHeading
              id="faq-title"
              eyebrow="Good to know"
              title="Frequently asked questions"
              description="Everything you need to book with confidence."
            />
            <div className="mt-7 rounded-[28px] border border-white/85 bg-gradient-to-br from-white/90 via-white/70 to-teal-50/70 p-6 shadow-[0_24px_60px_-38px_rgba(30,64,175,0.38)] ring-1 ring-white/80 backdrop-blur-xl">
              <p className="font-display text-sm font-bold text-slate-950">Still have questions?</p>
              <p className="mt-1.5 text-xs leading-5 text-slate-500">
                Browse doctors and clinics, or create an account to get started.
              </p>
              <div className="mt-4">
                <TextLink to="/register">Create a free account</TextLink>
              </div>
            </div>
          </div>

          <div className="space-y-3.5">
            {FAQS.map((faq) => (
              <details
                key={faq.question}
                className="group rounded-[22px] border border-white/85 bg-white/75 p-5 shadow-[0_18px_48px_-36px_rgba(30,64,175,0.36),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-xl transition duration-300 open:border-brand-200/80 open:bg-white open:shadow-[0_26px_60px_-34px_rgba(37,99,235,0.38)]"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-lg text-sm font-bold text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 [&::-webkit-details-marker]:hidden">
                  {faq.question}
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-50 text-slate-500 ring-1 ring-slate-100 transition duration-300 group-open:rotate-45 group-open:bg-gradient-to-br group-open:from-brand-500 group-open:to-teal-500 group-open:text-white group-open:ring-white/60">
                    <Icon name="plus" className="h-4 w-4" />
                  </span>
                </summary>
                <p className="mt-3.5 text-sm leading-6 text-slate-500">{faq.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className={`${CONTAINER} relative pb-20 pt-2 sm:pb-24`} aria-labelledby="cta-title">
        <div className="relative overflow-hidden rounded-[40px] bg-[linear-gradient(125deg,#1d4ed8_0%,#2563eb_38%,#0d9488_100%)] px-6 py-16 text-center shadow-[0_44px_110px_-38px_rgba(37,99,235,0.65)] ring-1 ring-white/20 sm:px-12 sm:py-20">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-auth-grid opacity-25" />
          <div aria-hidden="true" className="pointer-events-none absolute -left-16 -top-20 h-64 w-64 rounded-full bg-sky-300/25 blur-3xl" />
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 -right-12 h-72 w-72 rounded-full bg-teal-300/25 blur-3xl" />
          <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-0 h-40 w-72 -translate-x-1/2 rounded-full bg-violet-400/20 blur-3xl" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/60 to-transparent" />

          <h2
            id="cta-title"
            className="relative text-balance font-display text-3xl font-extrabold tracking-[-0.04em] text-white sm:text-4xl lg:text-5xl"
          >
            Your health can&rsquo;t wait.
          </h2>
          <p className="relative mx-auto mt-4 max-w-xl text-pretty text-sm leading-7 text-brand-50 sm:text-base">
            Find a verified specialist and book your next appointment in minutes.
          </p>
          <div className="relative mt-9 flex flex-col justify-center gap-3 sm:flex-row">
            <Link
              to="/doctors"
              className="inline-flex items-center justify-center rounded-xl bg-white px-6 py-3.5 text-sm font-bold text-brand-700 shadow-[0_18px_40px_-16px_rgba(2,6,23,0.45)] transition duration-300 hover:-translate-y-0.5 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-brand-600"
            >
              Find a doctor
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center justify-center rounded-xl border border-white/30 bg-white/10 px-6 py-3.5 text-sm font-bold text-white backdrop-blur transition duration-300 hover:-translate-y-0.5 hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-brand-600"
            >
              Create free account
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
