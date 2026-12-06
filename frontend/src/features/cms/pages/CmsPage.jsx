import { Link, useParams } from 'react-router-dom';
import EmptyState from '../../../components/EmptyState';
import ErrorState from '../../../components/ErrorState';
import { useGetCmsPageQuery } from '../../../api/cmsApi';
import { unwrap } from '../../../utils/envelope';

export default function CmsPage() {
  const { slug } = useParams();
  const { data, isLoading, error, refetch } = useGetCmsPageQuery(slug);
  const page = unwrap(data);

  if (isLoading) {
    return <p className="mx-auto max-w-3xl px-4 py-10 text-sm text-slate-500">Loading…</p>;
  }

  if (error) {
    if (error.status === 404) {
      return (
        <div className="mx-auto max-w-3xl px-4 py-10">
          <EmptyState
            title="Page not found"
            message="This page does not exist or is no longer published."
            action={
              <Link to="/" className="text-sm font-medium text-brand-600 hover:underline">
                Back to home
              </Link>
            }
          />
        </div>
      );
    }

    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <ErrorState message={error?.data?.message ?? 'Unable to load this page.'} onRetry={refetch} />
      </div>
    );
  }

  if (!page) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <EmptyState title="Page not found" />
      </div>
    );
  }

  return (
    <article className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-semibold text-slate-900">{page.title}</h1>
      <div className="mt-4 whitespace-pre-line text-sm leading-6 text-slate-600">{page.body}</div>
    </article>
  );
}
