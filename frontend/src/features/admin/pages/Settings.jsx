import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Button from '../../../components/Button';
import ErrorState from '../../../components/ErrorState';
import Modal from '../../../components/Modal';
import Textarea from '../../../components/Textarea';
import AdminHeader from '../components/AdminHeader';
import AdminTable from '../components/AdminTable';
import { useGetAdminSettingsQuery, useUpdateAdminSettingMutation } from '../../../api/adminApi';
import { handleApiError } from '../../../utils/errors';
import { formatDate } from '../../../utils/format';
import { usePermissions } from '../../../utils/permissions';

const stringify = (value) =>
  typeof value === 'string' ? value : JSON.stringify(value, null, 2);

export default function AdminSettings() {
  const { can } = usePermissions();
  const [editing, setEditing] = useState(null);
  const [text, setText] = useState('');
  const { data, isLoading, error } = useGetAdminSettingsQuery();
  const [updateSetting, { isLoading: saving }] = useUpdateAdminSettingMutation();
  const settings = data?.data ?? [];
  const canWrite = can('settings.write');

  useEffect(() => {
    if (editing) setText(stringify(editing.value));
  }, [editing]);

  const save = async () => {
    let value;
    try {
      value = JSON.parse(text);
    } catch {
      value = text;
    }
    try {
      await updateSetting({ key: editing.key, value }).unwrap();
      toast.success('Setting updated');
      setEditing(null);
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const columns = [
    { key: 'key', label: 'Key', render: (row) => <span className="font-mono text-xs">{row.key}</span> },
    {
      key: 'value',
      label: 'Value',
      render: (row) => (
        <code className="line-clamp-2 max-w-md break-all text-xs text-slate-600">
          {stringify(row.value)}
        </code>
      ),
    },
    {
      key: 'updatedAt',
      label: 'Updated',
      render: (row) => formatDate(row.updatedAt),
    },
    {
      key: 'actions',
      label: '',
      render: (row) =>
        canWrite ? (
          <Button variant="ghost" onClick={() => setEditing(row)}>
            Edit
          </Button>
        ) : null,
    },
  ];

  return (
    <div className="space-y-5">
      <AdminHeader
        title="Settings"
        description="Platform configuration values. Edit values as JSON or plain text."
      />

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading settings...</p>
      ) : error ? (
        <ErrorState message={error?.data?.message ?? 'Unable to load settings.'} />
      ) : (
        <AdminTable columns={columns} rows={settings} rowKey="key" emptyMessage="No settings configured." />
      )}

      <Modal
        open={Boolean(editing)}
        title={editing ? `Edit ${editing.key}` : ''}
        onClose={() => setEditing(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button onClick={save} loading={saving}>
              Save
            </Button>
          </>
        }
      >
        <Textarea label="Value" rows={8} value={text} onChange={(event) => setText(event.target.value)} />
      </Modal>
    </div>
  );
}
