import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Button from '../../../components/Button';
import Icon from '../../../components/icons';
import Rating from '../../../components/Rating';
import DoctorAvatar from '../../doctors/components/DoctorAvatar';
import DoctorCard from '../../doctors/components/DoctorCard';
import { useSearchDoctorsQuery } from '../../../api/doctorsApi';
import { useGetSpecializationsQuery } from '../../../api/specializationsApi';
import { unwrap, unwrapList } from '../../../utils/envelope';
import { formatMoney } from '../../../utils/format';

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

const FALLBACK_QUICK_LINKS = [
  { label: 'Cardiology', to: '/doctors?search=Cardiology' },
  { label: 'Dermatology', to: '/doctors?search=Dermatology' },
  { label: 'Pediatrics', to: '/doctors?search=Pediatrics' },
  { label: 'Dentistry', to: '/doctors?search=Dentistry' },
];

function iconForSpecialization(name = '') {
  return SPECIALIZATION_ICONS.find(([pattern]) => pattern.test(name))?.[1] ?? 'stethoscope';
}

function SectionHeading({ eyebrow, title, description, action }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl">
        {eyebrow ? (
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-600">{eyebrow}</p>
        ) : null}
        <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">{title}</h2>
        {description ? <p className="mt-2 text-sm leading-6 text-slate-500">{description}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

function HeroVisual({ doctor }) {
  const rating = doctor?.ratingAvg;
  const hasDoctor = Boolean(doctor?.id);
  const name = doctor?.fullName ?? 'Your next doctor';
  const specialty = doctor?.specializations?.[0]?.specialization?.name ?? 'Verified specialist';
  const experience = doctor?.experienceYears != null ? `${doctor.experienceYears} years` : 'Verified';
  const fee =
    doctor?.consultationFee != null ? formatMoney(doctor.consultationFee, doctor.currency) : 'Flexible';

  return (
    <div className="relative mx-auto w-full max-w-md lg:max-w-none">
      <div className="absolute -inset-4 rounded-[2.5rem] bg-gradient-to-br from-brand-500/10 via-transparent to-accent-500/10 blur-2xl" />
      <div className="relative overflow-hidden rounded-4xl border border-white/80 bg-gradient-to-br from-brand-50 via-white to-accent-50 p-6 shadow-soft sm:p-8">
        <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-brand-200/50 blur-2xl" />
        <div className="absolute -bottom-12 -left-10 h-40 w-40 rounded-full bg-accent-200/50 blur-2xl" />

        <div className="relative flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">Book in minutes</p>
            <p className="mt-1 text-sm text-slate-500">Real-time availability</p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Verified
          </span>
        </div>

        <div className="relative mt-6 rounded-3xl border border-white bg-white/90 p-5 shadow-soft backdrop-blur">
          <div className="flex items-center gap-4">
            <DoctorAvatar doctor={doctor ?? { fullName: name }} size="lg" />
            <div className="min-w-0">
              <h3 className="truncate text-lg font-semibold text-slate-950">{name}</h3>
              <p className="truncate text-sm text-slate-500">{specialty}</p>
              {rating != null ? (
                <Rating className="mt-1" value={rating} count={doctor?.ratingCount} />
              ) : (
                <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600">
                  <Icon name="check" className="h-3.5 w-3.5" />
                  Care team approved
                </p>
              )}
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-2xl bg-slate-50 px-3 py-2">
              <p className="text-slate-400">Experience</p>
              <p className="mt-0.5 font-medium text-slate-700">{experience}</p>
            </div>
            <div className="rounded-2xl bg-slate-50 px-3 py-2">
              <p className="text-slate-400">Consultation</p>
              <p className="mt-0.5 font-medium text-slate-700">{fee}</p>
            </div>
          </div>

          <Link
            to={hasDoctor ? `/doctors/${doctor.id}` : '/doctors'}
            className="mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-slate-950 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            {hasDoctor ? 'Book appointment' : 'Find a doctor'}
            <Icon name="arrowRight" className="h-4 w-4" />
          </Link>
        </div>

        <div className="relative mt-5 flex items-center justify-between gap-3 rounded-2xl border border-white bg-white/70 px-4 py-3 backdrop-blur">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
            <Icon name="video" className="h-4 w-4 text-brand-600" />
            Video and in-person
          </div>
          <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
            <Icon name="clock" className="h-4 w-4 text-accent-600" />
            30 min
          </div>
        </div>
      </div>

      <div className="absolute -left-5 top-10 hidden animate-float rounded-2xl border border-white bg-white/90 p-3 shadow-soft backdrop-blur sm:block">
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

      <div className="absolute -bottom-5 right-4 hidden rounded-2xl border border-white bg-white/90 p-3 shadow-soft backdrop-blur sm:block">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
            <Icon name="lock" className="h-4 w-4" />
          </span>
          <div>
            <p className="text-xs font-semibold text-slate-900">Private records</p>
            <p className="text-[10px] text-slate-500">Secure by default</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  const navigate = useNavigate();
  const [term, setTerm] = useState('');
  const { data: specializationsResponse } = useGetSpecializationsQuery();
  const { data: featuredResponse } = useSearchDoctorsQuery({ limit: 4, sort: 'rating_desc' });

  const specializations = unwrap(specializationsResponse) ?? [];
  const { items: featured } = unwrapList(featuredResponse);

  const quickLinks = specializations.length
    ? specializations.slice(0, 4).map((item) => ({
        label: item.name,
        to: `/doctors?specialization=${encodeURIComponent(item.slug)}`,
      }))
    : FALLBACK_QUICK_LINKS;

  const handleSearch = (event) => {
    event.preventDefault();
    const value = term.trim();
    navigate(value ? `/doctors?search=${encodeURIComponent(value)}` : '/doctors');
  };

  return (
    <div className="overflow-hidden">
      <section className="relative bg-white">
        <div className="absolute inset-0 bg-hero-grid opacity-70" />
        <div className="absolute -left-32 top-0 h-96 w-96 rounded-full bg-brand-100/70 blur-3xl" />
        <div className="absolute -right-24 top-24 h-80 w-80 rounded-full bg-accent-100/80 blur-3xl" />

        <div className="relative mx-auto grid max-w-7xl gap-12 px-4 pb-16 pt-14 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:px-8 lg:pb-24 lg:pt-20">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-brand-100 bg-white/80 px-3 py-1 text-xs font-medium text-brand-700 shadow-sm backdrop-blur">
              <span className="flex h-2 w-2 rounded-full bg-emerald-500" />
              Trusted care, on your schedule
            </span>

            <h1 className="mt-6 max-w-2xl text-4xl font-semibold tracking-tight text-slate-950 sm:text-5xl lg:text-6xl">
              Book the right doctor, <span className="text-gradient">at the right time.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-8 text-slate-600">
              Find verified specialists, compare availability, and book in-person or online consultations - all in
              one place.
            </p>

            <form
              className="mt-8 max-w-xl rounded-2xl border border-slate-200/80 bg-white p-2 shadow-lift sm:flex sm:items-center"
              onSubmit={handleSearch}
              role="search"
            >
              <div className="flex flex-1 items-center gap-3 px-3">
                <Icon name="search" className="h-5 w-5 shrink-0 text-slate-400" />
                <label htmlFor="doctor-search" className="sr-only">
                  Search doctors
                </label>
                <input
                  id="doctor-search"
                  type="search"
                  value={term}
                  onChange={(event) => setTerm(event.target.value)}
                  placeholder="Doctor, specialty, or clinic"
                  className="h-12 w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
                />
              </div>
              <Button type="submit" className="mt-2 h-12 w-full rounded-xl px-6 sm:mt-0 sm:w-auto">
                Search doctors
              </Button>
            </form>

            <div className="mt-5 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-slate-400">Popular:</span>
              {quickLinks.map((link) => (
                <Link
                  key={link.label}
                  to={link.to}
                  className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:border-brand-200 hover:bg-brand-50 hover:text-brand-700"
                >
                  {link.label}
                </Link>
              ))}
            </div>

            <div className="mt-10 grid max-w-xl grid-cols-3 gap-3 border-t border-slate-200/80 pt-6">
              {[
                { icon: 'shield', label: 'Verified doctors' },
                { icon: 'calendar', label: 'Easy booking' },
                { icon: 'lock', label: 'Private records' },
              ].map((item) => (
                <div key={item.label} className="flex items-center gap-2 text-sm text-slate-600">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                    <Icon name={item.icon} className="h-4 w-4" />
                  </span>
                  <span className="font-medium">{item.label}</span>
                </div>
              ))}
            </div>
          </div>

          <HeroVisual doctor={featured[0]} />
        </div>
      </section>

      {specializations.length ? (
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <SectionHeading
            eyebrow="Browse by need"
            title="Popular specializations"
            description="Explore care by specialty and find a doctor who understands exactly what you need."
            action={
              <Link
                to="/doctors"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:text-brand-700"
              >
                View all doctors
                <Icon name="arrowRight" className="h-4 w-4" />
              </Link>
            }
          />

          <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {specializations.slice(0, 8).map((item, index) => (
              <Link
                key={item.id}
                to={`/doctors?specialization=${encodeURIComponent(item.slug)}`}
                className="group relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-5 shadow-soft transition duration-200 hover:-translate-y-1 hover:border-brand-200 hover:shadow-lift"
              >
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br ${
                    SPECIALIZATION_ACCENTS[index % SPECIALIZATION_ACCENTS.length]
                  } text-white shadow-sm`}
                >
                  <Icon name={iconForSpecialization(item.name)} className="h-5 w-5" />
                </div>
                <p className="mt-4 text-sm font-semibold text-slate-950">{item.name}</p>
                <p className="mt-1 text-xs text-slate-500">Explore specialists</p>
                <Icon
                  name="arrowRight"
                  className="absolute right-5 top-5 h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600"
                />
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <section className="bg-slate-50/80 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeading
            eyebrow="Simple by design"
            title="How it works"
            description="From search to consultation, every step is built to feel clear and effortless."
          />

          <div className="relative mt-10 grid gap-4 md:grid-cols-3">
            <div className="absolute left-[16%] right-[16%] top-14 hidden h-px bg-gradient-to-r from-brand-200 via-slate-200 to-accent-200 md:block" />
            {STEPS.map((step, index) => (
              <div
                key={step.title}
                className="relative rounded-3xl border border-slate-200/80 bg-white p-6 shadow-soft"
              >
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${step.accent} text-white shadow-lg`}
                >
                  <Icon name={step.icon} className="h-6 w-6" />
                </div>
                <span className="absolute right-6 top-5 text-4xl font-semibold text-slate-100">0{index + 1}</span>
                <h3 className="mt-5 text-lg font-semibold text-slate-950">{step.title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-500">{step.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {featured.length ? (
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <SectionHeading
            eyebrow="Top rated"
            title="Meet our top-rated doctors"
            description="Experienced specialists with strong patient feedback, ready to help."
            action={
              <Link
                to="/doctors?sort=rating_desc"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:text-brand-700"
              >
                View all
                <Icon name="arrowRight" className="h-4 w-4" />
              </Link>
            }
          />
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {featured.map((doctor) => (
              <DoctorCard key={doctor.id} doctor={doctor} />
            ))}
          </div>
        </section>
      ) : null}

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-[0.95fr_1.05fr] lg:items-center">
          <div>
            <SectionHeading
              eyebrow="Why patients choose us"
              title="Care that feels effortless"
              description="Thoughtful tools and verified specialists make every part of your care experience feel simpler."
            />
            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              {FEATURES.map((feature) => (
                <div
                  key={feature.title}
                  className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-soft"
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

          <div className="relative overflow-hidden rounded-4xl bg-slate-950 p-8 text-white shadow-lift sm:p-10">
            <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-brand-500/30 blur-3xl" />
            <div className="absolute -bottom-20 -left-10 h-56 w-56 rounded-full bg-accent-500/20 blur-3xl" />

            <p className="relative text-xs font-semibold uppercase tracking-[0.2em] text-brand-200">
              A better care experience
            </p>
            <h3 className="relative mt-3 max-w-md text-3xl font-semibold tracking-tight">
              One place for every step of your care.
            </h3>
            <p className="relative mt-3 max-w-md text-sm leading-7 text-slate-300">
              From your first search to follow-up care, keep appointments, prescriptions, and records together.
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
                className="inline-flex items-center justify-center rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-brand-50"
              >
                Find a doctor
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center justify-center rounded-xl border border-white/20 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10"
              >
                Create account
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-16 pt-4 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-4xl bg-gradient-to-br from-brand-600 via-brand-600 to-accent-600 px-6 py-12 text-center shadow-lift sm:px-12">
          <div className="absolute -left-16 -top-16 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
          <div className="absolute -bottom-20 -right-10 h-64 w-64 rounded-full bg-white/10 blur-2xl" />

          <h2 className="relative text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            Your health can&rsquo;t wait.
          </h2>
          <p className="relative mx-auto mt-3 max-w-xl text-sm leading-7 text-brand-50">
            Find a verified specialist and book your next appointment in minutes.
          </p>
          <div className="relative mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link
              to="/doctors"
              className="inline-flex items-center justify-center rounded-xl bg-white px-5 py-3 text-sm font-semibold text-brand-700 shadow-sm transition hover:bg-brand-50"
            >
              Find a doctor
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center justify-center rounded-xl border border-white/30 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
            >
              Create free account
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
