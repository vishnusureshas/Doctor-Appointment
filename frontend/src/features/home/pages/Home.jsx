import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Button from '../../../components/Button';
import Card from '../../../components/Card';
import DoctorCard from '../../doctors/components/DoctorCard';
import { useSearchDoctorsQuery } from '../../../api/doctorsApi';
import { useGetSpecializationsQuery } from '../../../api/specializationsApi';
import { unwrap, unwrapList } from '../../../utils/envelope';

const STEPS = [
  {
    title: 'Search',
    description: 'Filter by specialization, location, fee, language and availability.',
  },
  {
    title: 'Book',
    description: 'Pick a slot that suits you and confirm your appointment in minutes.',
  },
  {
    title: 'Consult',
    description: 'Meet your doctor in person, by video or over the phone.',
  },
];

export default function Home() {
  const navigate = useNavigate();
  const [term, setTerm] = useState('');
  const { data: specializationsResponse } = useGetSpecializationsQuery();
  const { data: featuredResponse } = useSearchDoctorsQuery({ limit: 4, sort: 'rating_desc' });

  const specializations = unwrap(specializationsResponse) ?? [];
  const { items: featured } = unwrapList(featuredResponse);

  const handleSearch = (event) => {
    event.preventDefault();
    const value = term.trim();
    navigate(value ? `/doctors?search=${encodeURIComponent(value)}` : '/doctors');
  };

  return (
    <div>
      <section className="bg-gradient-to-br from-brand-50 via-white to-white">
        <div className="mx-auto max-w-6xl px-4 py-16 text-center">
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Book the right doctor, at the right time.
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-600 sm:text-base">
            Search verified specialists, compare availability and book in-person or online consultations.
          </p>

          <form
            className="mx-auto mt-8 flex max-w-xl flex-col gap-2 sm:flex-row"
            onSubmit={handleSearch}
            role="search"
          >
            <label htmlFor="doctor-search" className="sr-only">
              Search doctors
            </label>
            <input
              id="doctor-search"
              type="search"
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              placeholder="Doctor name, specialization or clinic"
              className="w-full rounded-md border border-surface-border bg-white px-4 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
            />
            <Button type="submit" className="shrink-0 px-6 py-2.5">
              Search
            </Button>
          </form>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-sm">
            <Link to="/doctors" className="font-medium text-brand-600 hover:underline">
              Browse all doctors
            </Link>
            <span className="text-slate-300" aria-hidden="true">
              |
            </span>
            <Link to="/register" className="text-slate-600 hover:text-brand-600">
              Register as a doctor
            </Link>
          </div>
        </div>
      </section>

      {specializations.length ? (
        <section className="mx-auto max-w-6xl px-4 py-10">
          <h2 className="text-lg font-semibold text-slate-900">Popular specializations</h2>
          <div className="mt-4 flex flex-wrap gap-2">
            {specializations.slice(0, 12).map((item) => (
              <Link
                key={item.id}
                to={`/doctors?specialization=${encodeURIComponent(item.slug)}`}
                className="rounded-full border border-surface-border bg-white px-4 py-1.5 text-sm text-slate-600 transition hover:border-brand-300 hover:text-brand-700"
              >
                {item.name}
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <section className="mx-auto max-w-6xl px-4 py-10">
        <h2 className="text-lg font-semibold text-slate-900">How it works</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {STEPS.map((step, index) => (
            <Card key={step.title} className="p-5">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-50 text-sm font-semibold text-brand-700">
                {index + 1}
              </div>
              <h3 className="mt-3 text-base font-semibold text-slate-900">{step.title}</h3>
              <p className="mt-1 text-sm text-slate-500">{step.description}</p>
            </Card>
          ))}
        </div>
      </section>

      {featured.length ? (
        <section className="mx-auto max-w-6xl px-4 pb-14">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-slate-900">Top-rated doctors</h2>
            <Link to="/doctors?sort=rating_desc" className="text-sm font-medium text-brand-600 hover:underline">
              View all
            </Link>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {featured.map((doctor) => (
              <DoctorCard key={doctor.id} doctor={doctor} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
