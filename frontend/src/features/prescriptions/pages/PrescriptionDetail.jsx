import { Link, useParams } from 'react-router-dom';
import Badge from '../../../components/Badge';
import Button from '../../../components/Button';
import Card from '../../../components/Card';
import ErrorState from '../../../components/ErrorState';
import { useGetPrescriptionQuery } from '../../../api/healthcareApi';
import { unwrap } from '../../../utils/envelope';
import { formatDate } from '../../../utils/format';

// Structured print view: builds DOM nodes with textContent only, so no
// untrusted HTML is ever injected (plan 15 - no dangerouslySetInnerHTML).
function printPrescription(prescription) {
  const win = window.open('', '_blank', 'width=720,height=900');
  if (!win) return;
  const doc = win.document;
  const h1 = doc.createElement('h1');
  h1.textContent = 'Prescription';
  const meta = doc.createElement('p');
  meta.textContent = `Issued ${formatDate(prescription.createdAt, { dateStyle: 'medium' })}${
    prescription.followUpDate
      ? ` - follow-up ${formatDate(`${String(prescription.followUpDate).slice(0, 10)}T12:00:00`)}`
      : ''
  }`;
  doc.body.appendChild(h1);
  doc.body.appendChild(meta);

  if (prescription.diagnosis) {
    const h2 = doc.createElement('h2');
    h2.textContent = 'Diagnosis';
    const p = doc.createElement('p');
    p.textContent = prescription.diagnosis;
    doc.body.append(h2, p);
  }

  const list = doc.createElement('ul');
  for (const item of prescription.items ?? []) {
    const li = doc.createElement('li');
    const name = doc.createElement('strong');
    name.textContent = item.medicineName;
    li.appendChild(name);
    const detail = [item.dosage, item.frequency, item.duration, item.route, item.instructions]
      .filter(Boolean)
      .join(' | ');
    if (detail) {
      const span = doc.createElement('span');
      span.textContent = ` - ${detail}`;
      li.appendChild(span);
    }
    list.appendChild(li);
  }
  doc.body.appendChild(list);

  if (prescription.instructions) {
    const h2 = doc.createElement('h2');
    h2.textContent = 'Instructions';
    const p = doc.createElement('p');
    p.textContent = prescription.instructions;
    doc.body.append(h2, p);
    win.print();
  } else {
    win.print();
  }
}

export default function PrescriptionDetail() {
  const { id } = useParams();
  const { data, isLoading, error, refetch } = useGetPrescriptionQuery(id);
  const prescription = unwrap(data);

  if (isLoading) return <p className="text-sm text-slate-500">Loading prescription...</p>;

  if (error || !prescription) {
    return (
      <ErrorState
        message={error?.data?.message ?? 'Unable to load this prescription.'}
        onRetry={refetch}
      />
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to="/patient/prescriptions" className="text-sm text-brand-600 hover:underline">
            Back to prescriptions
          </Link>
          <h1 className="mt-2 text-xl font-semibold text-slate-900">
            {prescription.diagnosis || 'Prescription'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Issued {formatDate(prescription.createdAt, { dateStyle: 'full' })}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone="green">Published</Badge>
          <Button variant="secondary" onClick={() => printPrescription(prescription)}>
            Download / print
          </Button>
        </div>
      </div>

      <Card className="p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
          Medicines
        </h2>
        <ul className="mt-3 divide-y divide-surface-border">
          {(prescription.items ?? []).map((item) => (
            <li key={item.id} className="py-3">
              <p className="font-medium text-slate-800">{item.medicineName}</p>
              <p className="mt-0.5 text-sm text-slate-600">
                {[item.dosage, item.frequency, item.duration, item.route]
                  .filter(Boolean)
                  .join(' | ') || 'No dosage details provided'}
              </p>
              {item.instructions ? (
                <p className="mt-0.5 text-xs text-slate-500">{item.instructions}</p>
              ) : null}
            </li>
          ))}
        </ul>
      </Card>

      {prescription.instructions ? (
        <Card className="p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
            Instructions
          </h2>
          <p className="mt-2 whitespace-pre-line text-sm text-slate-700">
            {prescription.instructions}
          </p>
        </Card>
      ) : null}

      {prescription.followUpDate ? (
        <Card className="p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
            Follow-up
          </h2>
          <p className="mt-2 text-sm text-slate-700">
            {formatDate(`${String(prescription.followUpDate).slice(0, 10)}T12:00:00`, {
              dateStyle: 'full',
            })}
          </p>
        </Card>
      ) : null}
    </div>
  );
}
