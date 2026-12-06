import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Badge from '../../../components/Badge';
import Button from '../../../components/Button';
import ErrorState from '../../../components/ErrorState';
import Input from '../../../components/Input';
import Modal from '../../../components/Modal';
import Select from '../../../components/Select';
import Textarea from '../../../components/Textarea';
import { statusTone } from '../../../components/badgeMap';
import AdminHeader from '../components/AdminHeader';
import AdminTable from '../components/AdminTable';
import {
  useCreateAdminCmsPageMutation,
  useGetAdminCmsPagesQuery,
  usePublishAdminCmsPageMutation,
  useUpdateAdminCmsPageMutation,
} from '../../../api/adminApi';
import { handleApiError } from '../../../utils/errors';
import { formatDate } from '../../../utils/format';
import { usePermissions } from '../../../utils/permissions';

const empty = { slug: '', title: '', body: '', status: 'DRAFT' };
const STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'];

export default function AdminCms() {
  const { can } = usePermissions();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(empty);
  const { data, isLoading, error } = useGetAdminCmsPagesQuery();
  const [createPage, { isLoading: creating }] = useCreateAdminCmsPageMutation();
  const [updatePage, { isLoading: updating }] = useUpdateAdminCmsPageMutation();
  const [publishPage, { isLoading: publishing, originalArgs }] = usePublishAdminCmsPageMutation();
  const pages = data?.data ?? [];
  const canWrite = can('cms.write');

  useEffect(() => {
    if (!open) return;
    setForm(
      editing
        ? {
            slug: editing.slug,
            title: editing.title,
            body: editing.body,
            status: editing.status ?? 'DRAFT',
          }
        : empty,
    );
  }, [open, editing]);

  const submit = async () => {
    if (!form.title.trim() || !form.body.trim() || (!editing && !form.slug.trim())) {
      toast.error('Slug, title and body are required');
      return;
    }
    const body = {
      ...(editing ? {} : { slug: form.slug.trim() }),
      title: form.title.trim(),
      body: form.body,
      ...(editing ? { status: form.status } : {}),
    };
    try {
      if (editing) await updatePage({ id: editing.id, ...body }).unwrap();
      else await createPage(body).unwrap();
      toast.success(editing ? 'Content updated' : 'Content created');
      setOpen(false);
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const publish = async (id) => {
    try {
      await publishPage(id).unwrap();
      toast.success('Content published');
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const columns = [
    { key: 'slug', label: 'Slug', render: (row) => <span className="font-mono text-xs">{row.slug}</span> },
    { key: 'title', label: 'Title' },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <Badge tone={statusTone(row.status)}>{row.status}</Badge>,
    },
    { key: 'updatedAt', label: 'Updated', render: (row) => formatDate(row.updatedAt) },
    {
      key: 'actions',
      label: '',
      render: (row) =>
        canWrite ? (
          <div className="flex gap-1">
            <Button variant="ghost" onClick={() => { setEditing(row); setOpen(true); }}>
              Edit
            </Button>
            {row.status !== 'PUBLISHED' ? (
              <Button
                variant="ghost"
                onClick={() => publish(row.id)}
                loading={publishing && originalArgs === row.id}
              >
                Publish
              </Button>
            ) : null}
          </div>
        ) : null,
    },
  ];

  return (
    <div className="space-y-5">
      <AdminHeader
        title="CMS"
        description="Manage public pages such as about, terms and privacy."
        actions={canWrite ? <Button onClick={() => { setEditing(null); setOpen(true); }}>New page</Button> : null}
      />

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading content...</p>
      ) : error ? (
        <ErrorState message={error?.data?.message ?? 'Unable to load CMS content.'} />
      ) : (
        <AdminTable columns={columns} rows={pages} emptyMessage="No CMS pages yet." />
      )}

      <Modal
        open={open}
        title={editing ? 'Edit content' : 'New content'}
        onClose={() => setOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={submit} loading={creating || updating}>
              {editing ? 'Save changes' : 'Create'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Input
            label="Slug"
            value={form.slug}
            onChange={(event) => setForm((prev) => ({ ...prev, slug: event.target.value }))}
            disabled={Boolean(editing)}
            hint="Lowercase letters, numbers and dashes."
          />
          <Input
            label="Title"
            value={form.title}
            onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
          />
          <Textarea
            label="Body"
            rows={10}
            value={form.body}
            onChange={(event) => setForm((prev) => ({ ...prev, body: event.target.value }))}
          />
          {editing ? (
            <Select
              label="Status"
              value={form.status}
              onChange={(event) => setForm((prev) => ({ ...prev, status: event.target.value }))}
            >
              {STATUSES.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </Select>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}
