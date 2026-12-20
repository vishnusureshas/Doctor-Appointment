import { useSearchParams } from 'react-router-dom';
import Badge from '../../../components/Badge';
import Button from '../../../components/Button';
import EmptyState from '../../../components/EmptyState';
import ErrorState from '../../../components/ErrorState';
import Pagination from '../../../components/Pagination';
import DoctorCard from '../components/DoctorCard';
import DoctorFilters from '../components/DoctorFilters';
import {
  useSearchDoctorsQuery,
  useSemanticSearchDoctorsQuery,
} from '../../../api/doctorsApi';
import { useListClinicsQuery } from '../../../api/clinicsApi';
import { useGetSpecializationsQuery } from '../../../api/specializationsApi';
import { unwrap, unwrapList } from '../../../utils/envelope';

const PAGE_SIZE = 12;

function buildQuery(searchParams) {
  const query = {
    page: Math.max(1, Number(searchParams.get('page')) || 1),
    limit: PAGE_SIZE,
  };

  for (const key of ['search', 'specialization', 'clinicId', 'location', 'language', 'consultationType', 'date', 'sort']) {
    const value = searchParams.get(key);
    if (value) query[key] = value;
  }

  for (const key of ['minExperience', 'maxFee', 'minRating']) {
    const raw = searchParams.get(key);
    if (raw !== null && raw !== '') {
      const value = Number(raw);
      if (!Number.isNaN(value)) query[key] = value;
    }
  }

  if (searchParams.get('availableOnly') === 'true' && query.date) {
    query.availableOnly = true;
  }

  return query;
}

function initialFilters(searchParams) {
  const maxFee = searchParams.get('maxFee');
  return {
    search: searchParams.get('search') ?? '',
    specialization: searchParams.get('specialization') ?? '',
    clinicId: searchParams.get('clinicId') ?? '',
    location: searchParams.get('location') ?? '',
    language: searchParams.get('language') ?? '',
    minExperience: searchParams.get('minExperience') ?? '',
    maxFee: maxFee ? String(Number(maxFee) / 100) : '',
    minRating: searchParams.get('minRating') ?? '',
    consultationType: searchParams.get('consultationType') ?? '',
    date: searchParams.get('date') ?? '',
    availableOnly: searchParams.get('availableOnly') === 'true',
    sort: searchParams.get('sort') ?? 'rating_desc',
  };
}

export default function DoctorsSearch() {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = buildQuery(searchParams);
  const filters = initialFilters(searchParams);
  const { search: searchTerm, ...semanticFilters } = query;
  const useSemantic = Boolean(searchTerm && searchTerm.trim().length >= 3);
  const semanticParams = { ...semanticFilters, q: searchTerm };

  const keywordQuery = useSearchDoctorsQuery(query, { skip: useSemantic });
  const semanticQuery = useSemanticSearchDoctorsQuery(semanticParams, { skip: !useSemantic });
  const { data, isLoading, isFetching, error, refetch } = useSemantic
    ? semanticQuery
    : keywordQuery;
  const { data: specializationsResponse } = useGetSpecializationsQuery();
  const { data: clinicsResponse } = useListClinicsQuery();

  const { items, pagination } = unwrapList(data);
  const meta = data?.meta;
  const specializations = unwrap(specializationsResponse) ?? [];
  const clinics = unwrap(clinicsResponse) ?? [];

  const applyFilters = (values) => {
    const next = new URLSearchParams();

    for (const key of ['search', 'specialization', 'clinicId', 'location', 'language', 'consultationType', 'date']) {
      if (values[key]) next.set(key, values[key]);
    }

    if (values.minExperience !== '') next.set('minExperience', values.minExperience);
    if (values.minRating !== '' && Number(values.minRating) > 0) next.set('minRating', values.minRating);
    if (values.maxFee !== '' && Number(values.maxFee) > 0) {
      next.set('maxFee', String(Math.round(Number(values.maxFee) * 100)));
    }
    if (values.availableOnly && values.date) next.set('availableOnly', 'true');
    if (values.sort) next.set('sort', values.sort);

    next.set('page', '1');
    setSearchParams(next);
  };

  const clearFilters = () => setSearchParams({});

  const changePage = (page) => {
    const next = new URLSearchParams(searchParams);
    next.set('page', String(page));
    setSearchParams(next);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-slate-900">Find a doctor</h1>
        <p className="mt-1 text-sm text-slate-500">
          {isLoading ? 'Searching…' : `${pagination.total} doctor${pagination.total === 1 ? '' : 's'} available`}
        </p>
        {meta?.semantic || meta?.fallback ? (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {meta.semantic ? <Badge tone="blue">Smart results</Badge> : null}
            {meta.fallback ? <Badge tone="amber">Showing keyword results</Badge> : null}
          </div>
        ) : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <aside className="h-fit rounded-lg border border-surface-border bg-white p-4 lg:sticky lg:top-20">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">Filters</h2>
          <DoctorFilters
            key={searchParams.toString()}
            specializations={specializations}
            clinics={clinics}
            initial={filters}
            onApply={applyFilters}
            onClear={clearFilters}
          />
        </aside>

        <section aria-live="polite">
          {error ? (
            <ErrorState
              message={error?.data?.message ?? 'Unable to load doctors right now.'}
              onRetry={refetch}
            />
          ) : isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, index) => (
                <div
                  key={index}
                  className="h-52 animate-pulse rounded-lg border border-surface-border bg-white"
                />
              ))}
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              title="No doctors found"
              message="Try widening your filters or searching a different specialization."
              action={
                <Button variant="secondary" onClick={clearFilters}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <div className="space-y-6">
              {isFetching ? <p className="text-xs text-slate-400">Updating results…</p> : null}

              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {items.map((doctor) => (
                  <DoctorCard key={doctor.id} doctor={doctor} />
                ))}
              </div>

              <Pagination
                page={pagination.page}
                totalPages={pagination.totalPages}
                onChange={changePage}
              />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
