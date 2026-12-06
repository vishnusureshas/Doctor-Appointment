import { useRef, useState } from 'react';
import toast from 'react-hot-toast';
import Badge from '../../../components/Badge';
import Button from '../../../components/Button';
import Select from '../../../components/Select';
import { statusTone } from '../../../components/badgeMap';
import { useUploadDoctorDocumentMutation } from '../../../api/doctorApi';
import { useLazyGetFileSignedUrlQuery } from '../../../api/healthcareApi';
import { handleApiError } from '../../../utils/errors';
import { unwrap } from '../../../utils/envelope';

const TYPES = [
  { value: 'CERTIFICATE', label: 'Medical certificate' },
  { value: 'LICENSE', label: 'Practice licence' },
  { value: 'ID_PROOF', label: 'Government ID' },
];

export default function DocumentUploader({ doctor, onChanged }) {
  const inputRef = useRef(null);
  const [type, setType] = useState('CERTIFICATE');
  const [upload, { isLoading }] = useUploadDoctorDocumentMutation();
  const [fetchSignedUrl, { isFetching: opening }] = useLazyGetFileSignedUrlQuery();

  const onFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);
    formData.append('type', type);

    try {
      await upload(formData).unwrap();
      toast.success('Document uploaded');
      onChanged?.();
    } catch (error) {
      handleApiError(error?.data ?? error);
    }
  };

  const openDocument = async (fileKey) => {
    try {
      const response = await fetchSignedUrl(fileKey).unwrap();
      const url = unwrap(response)?.url;
      if (!url) {
        toast.error('Unable to create a file link.');
        return;
      }
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (error) {
      handleApiError(error?.data ?? error);
    }
  };

  const documents = doctor?.documents ?? [];

  return (
    <section className="rounded-lg border border-surface-border bg-white p-5">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
        Verification documents
      </h2>
      <p className="mt-1 text-xs text-slate-500">
        Upload a medical certificate or practice licence (PDF, JPG or PNG, up to 5 MB).
      </p>

      <div className="mt-3 flex flex-wrap items-end gap-2">
        <div className="w-56">
          <Select label="Document type" value={type} onChange={(event) => setType(event.target.value)}>
            {TYPES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,image/jpeg,image/png"
          className="sr-only"
          onChange={onFile}
          aria-label="Choose document file"
        />
        <Button variant="secondary" loading={isLoading} onClick={() => inputRef.current?.click()}>
          Choose file
        </Button>
      </div>

      {documents.length ? (
        <ul className="mt-4 divide-y divide-surface-border">
          {documents.map((document) => (
            <li key={document.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div>
                <p className="text-sm font-medium text-slate-700">
                  {TYPES.find((item) => item.value === document.type)?.label ?? document.type}
                </p>
                <p className="text-xs text-slate-400">
                  Uploaded {new Date(document.createdAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={statusTone(document.status)}>{document.status}</Badge>
                <Button
                  variant="ghost"
                  loading={opening}
                  onClick={() => openDocument(document.fileKey)}
                >
                  View
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-slate-500">No documents uploaded yet.</p>
      )}
    </section>
  );
}
