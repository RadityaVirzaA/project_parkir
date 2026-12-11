import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Button, Field, Notice } from '../../components/ui.jsx';
import { formatVehicleType } from '../../lib/format.js';
import { roles } from '../../lib/roles.js';
import { adminError, adminRecordPath, adminWriteUncertain, initialValues, isActive, requireAdminResult, resources, validateAdminChange } from './adminModel.js';

function RecordFields({ section, row, values, errors, setValue, activeTypes }) {
  const input = (key, label, options = {}) => (
    <Field label={label} error={errors[key]} hint={options.hint}>
      <input
        value={values[key]}
        onChange={event => setValue(key, event.target.value)}
        type={options.type ?? 'text'}
        className={options.className}
        inputMode={options.inputMode}
        maxLength={options.maxLength}
        autoComplete={options.autoComplete}
        required={options.required ?? true}
      />
    </Field>
  );
  const statusField = row && (
    <Field label="Status" hint={section === 'users' ? 'Perubahan akun mengakhiri sesi aktif akun tersebut.' : undefined}>
      <select
        value={values.active ? 'active' : 'inactive'}
        onChange={event => setValue('active', event.target.value === 'active')}
      >
        <option value="active">Aktif</option>
        <option value="inactive">Nonaktif</option>
      </select>
    </Field>
  );

  if (section === 'users') {
    return (
      <>
        {!row && input('username', 'Nama pengguna', { maxLength: 50, autoComplete: 'off' })}
        <Field label="Peran" error={errors.role}>
          <select value={values.role} onChange={event => setValue('role', event.target.value)} required>
            <option disabled value="">Pilih peran</option>
            {Object.entries(roles).map(([key, role]) => <option key={key} value={key}>{role.label}</option>)}
          </select>
        </Field>
        {statusField}
        {input('password', row ? 'Kata sandi baru' : 'Kata sandi', {
          type: 'password', maxLength: 128, autoComplete: 'new-password', required: !row,
          hint: row ? 'Biarkan kosong untuk memakai kata sandi yang sama.' : 'Gunakan 10–128 karakter.'
        })}
      </>
    );
  }
  if (section === 'rates') {
    return (
      <>
        {!row && input('vehicle_type', 'Jenis kendaraan', { maxLength: 40 })}
        {input('hourly_rate', 'Tarif per jam (rupiah)', { inputMode: 'numeric', className: 'numeric' })}
        {statusField}
      </>
    );
  }
  const typeField = (
    <Field label="Jenis kendaraan" error={errors.vehicle_type}
      hint={section === 'areas' && row ? 'Jenis hanya dapat diubah sebelum area memiliki riwayat parkir.' : undefined}>
      <select
        value={values.vehicle_type}
        onChange={event => setValue('vehicle_type', event.target.value)}
        disabled={!row && activeTypes.length === 0}
        required={!row || section === 'vehicles'}
      >
        <option disabled value="">Pilih jenis kendaraan</option>
        {row?.vehicle_type && !activeTypes.includes(row.vehicle_type) &&
          <option value={row.vehicle_type}>{formatVehicleType(row.vehicle_type)}</option>}
        {activeTypes.map(type => <option key={type} value={type}>{formatVehicleType(type)}</option>)}
      </select>
    </Field>
  );
  if (section === 'areas') {
    return (
      <>
        {input('name', 'Nama area', { maxLength: 100 })}
        {typeField}
        {input('capacity', 'Kapasitas', {
          inputMode: 'numeric',
          className: 'numeric',
          hint: row ? `${row.occupied} kendaraan terisi saat daftar dimuat.` : undefined
        })}
        {statusField}
      </>
    );
  }
  return (
    <>
      {input('plate', 'Nomor plat', { maxLength: 100, className: 'type-code', autoComplete: 'off' })}
      {typeField}
    </>
  );
}

export function AdminEditor({ api, section, editor, onClose, onReload, onSaved, onChangeStatus }) {
  const { row, mode } = editor;
  const resource = resources[section];
  const deleting = mode === 'delete';
  const title = `${deleting ? 'Hapus' : row ? 'Ubah' : 'Tambah'} ${resource.noun}`;
  const dialog = useRef(null);
  const submission = useRef(false);
  const attemptedBody = useRef();
  const focusInvalid = useRef(false);
  // Isi form dari baris lama saat mengubah data dan siapkan state galat.
  const [values, setValues] = useState(() => initialValues(section, row));
  const [errors, setErrors] = useState({});
  const [problem, setProblem] = useState(null);
  const [busy, setBusy] = useState(false);
  const [rateAttempt, setRateAttempt] = useState(0);
  const [rateResult, setRateResult] = useState(null);
  const needsRates = (section === 'vehicles' || section === 'areas') && !deleting;
  const currentRates = rateResult?.attempt === rateAttempt ? rateResult : null;
  const activeTypes = currentRates?.types ?? [];
  const vehicleDeletionBlocked = deleting && section === 'vehicles' && problem?.code === 'DATA_IN_USE';

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  useLayoutEffect(() => {
    if (focusInvalid.current) {
      dialog.current.querySelector('[aria-invalid="true"]')?.focus();
      focusInvalid.current = false;
    }
  }, [errors]);

  useEffect(() => {
    if (!needsRates) return undefined;
    const controller = new AbortController();
    api('/admin/tarif', { signal: controller.signal }).then(({ data }) => {
      if (!Array.isArray(data)) throw new Error('Pilihan jenis tidak dapat dibaca.');
      if (!controller.signal.aborted) {
        const types = data.filter(rate => isActive(rate.active)).map(rate => rate.vehicle_type);
        setRateResult({ attempt: rateAttempt, types });
      }
    }).catch(() => {
      if (!controller.signal.aborted) setRateResult({ attempt: rateAttempt, failed: true });
    });
    return () => controller.abort();
  }, [api, needsRates, rateAttempt]);

  function setValue(key, value) {
    setValues(previous => ({ ...previous, [key]: value }));
    if (errors[key]) setErrors(previous => ({ ...previous, [key]: '' }));
    setProblem(null);
  }

  function close() {
    if (submission.current) return;
    if (problem?.uncertain) onReload({ uncertain: true, row, body: attemptedBody.current });
    else onClose();
  }

  async function submit(event) {
    event.preventDefault();
    // Tahan kirim ganda dan arahkan hasil yang belum pasti ke pemeriksaan daftar. #crud
    if (submission.current || problem?.uncertain || vehicleDeletionBlocked) return;
    let body;

    if (!deleting) {
      // Periksa isian dan bentuk payload sesuai jenis data Admin. #validasi #payload
      const result = validateAdminChange(section, values, row);
      body = result.body;
      if (needsRates && body.vehicle_type && !activeTypes.includes(body.vehicle_type)) {
        result.errors.vehicle_type = 'Pilih jenis kendaraan dengan tarif aktif.';
      }
      focusInvalid.current = Object.keys(result.errors).length > 0;
      setErrors(result.errors);
      setProblem(null);
      if (focusInvalid.current) return;
      if (result.unchanged) {
        setProblem({ message: 'Ubah setidaknya satu isian sebelum menyimpan.' });
        return;
      }
    }

    attemptedBody.current = body;
    submission.current = true;
    setBusy(true);
    setProblem(null);
    try {
      // Gunakan POST untuk tambah, PATCH untuk ubah, dan DELETE untuk hapus. #crud #tambah-data #ubah-data #hapus-data
      const method = deleting ? 'DELETE' : row ? 'PATCH' : 'POST';
      const path = row ? adminRecordPath(section, row) : resource.path;
      const response = await api(path, { method, body, signal: AbortSignal.timeout(15000) });
      // Periksa bentuk hasil API sebelum mengabarkan sukses ke tabel. #respons
      requireAdminResult(section, method, response, row);
      onSaved({ mode, row, body });
    } catch (error) {
      // Bedakan hasil simpan yang belum diketahui dari galat yang sudah dijawab API. #error
      if (adminWriteUncertain(error)) {
        setProblem({ uncertain: true, message: 'Hasil perubahan belum diketahui. Periksa daftar dan log aktivitas sebelum mencoba lagi.' });
      } else {
        setProblem({ code: error.code, message: adminError(section, error) });
        if (needsRates && error.code === 'RATE_UNAVAILABLE') setRateAttempt(attempt => attempt + 1);
      }
    } finally {
      setBusy(false);
      submission.current = false;
    }
  }

  const createBlocked = needsRates && !row && activeTypes.length === 0;
  const canChangeStatus = problem?.code === 'DATA_IN_USE' && section !== 'vehicles' && isActive(row?.active);

  return (
    <dialog
      className="control-dialog admin-dialog"
      ref={dialog}
      aria-labelledby="admin-dialog-title"
      aria-describedby={deleting ? 'admin-delete-description' : undefined}
      onCancel={event => { event.preventDefault(); close(); }}
    >
      <div className="admin-dialog-heading">
        <h2 id="admin-dialog-title">{title}</h2>
        {row && <p className={section === 'vehicles' ? 'type-code' : 'text-meta'}>
          {section === 'rates' ? formatVehicleType(row.vehicle_type) : row[resource.label]}
        </p>}
      </div>
      <form className="form-stack admin-dialog-form" onSubmit={submit} aria-busy={busy} noValidate>
        {deleting ? (
          <p id="admin-delete-description">{section === 'vehicles'
            ? 'Hanya kendaraan tanpa riwayat parkir yang dapat dihapus permanen. Sistem memeriksa riwayat saat Anda mengonfirmasi.'
            : 'Penghapusan bersifat permanen. Sistem menolak penghapusan data yang masih digunakan.'}</p>
        ) : (
          <>
            <fieldset className="form-stack" disabled={busy || problem?.uncertain}>
              <RecordFields section={section} row={row} values={values} errors={errors} setValue={setValue} activeTypes={activeTypes} />
            </fieldset>
            {needsRates && !currentRates && <Notice>Memuat jenis kendaraan…</Notice>}
            {needsRates && currentRates?.failed && (
              <div className="form-stack">
                <Notice tone="warning">Jenis kendaraan gagal dimuat.</Notice>
                <Button onClick={() => setRateAttempt(attempt => attempt + 1)} disabled={busy || problem?.uncertain}>
                  Muat ulang jenis
                </Button>
              </div>
            )}
            {createBlocked && currentRates && !currentRates.failed && <Notice>Belum ada jenis kendaraan dengan tarif aktif.</Notice>}
          </>
        )}
        {/* Pilih peringatan atau pesan galat sesuai hasil permintaan. #pesan-gagal #umpan-balik */}
        {problem && <Notice tone={problem.uncertain ? 'warning' : 'error'}>{problem.message}</Notice>}
        <div className="row-actions admin-dialog-actions">
          {problem?.uncertain ? (
            <Button variant="primary" onClick={close}>Periksa daftar</Button>
          ) : (
            <>
              <Button onClick={close} disabled={busy}>Batal</Button>
              {canChangeStatus && <Button onClick={onChangeStatus}>Ubah status</Button>}
              {(problem?.code === 'NOT_FOUND' || problem?.code === 'CAPACITY_TOO_SMALL') &&
                <Button onClick={() => onReload({ row })}>Muat ulang daftar</Button>}
              <Button type="submit" variant={deleting ? 'danger' : 'primary'} disabled={busy || createBlocked || vehicleDeletionBlocked}>
                {busy ? 'Memproses…' : deleting ? 'Hapus permanen' : row ? 'Simpan perubahan' : 'Simpan'}
              </Button>
            </>
          )}
        </div>
      </form>
    </dialog>
  );
}
