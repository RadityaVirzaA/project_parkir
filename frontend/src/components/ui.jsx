import { cloneElement, useId } from 'react';
import { LoaderCircle } from 'lucide-react';

export function Wordmark({ as: Tag = 'span', className = '', ...props }) {
  return <Tag className={`wordmark ${className}`} {...props}>RUANG<span>.</span></Tag>;
}

export function Button({ className = '', variant = 'secondary', type = 'button', ...props }) {
  return <button className={`control-button ${className}`} data-variant={variant} type={type} {...props} />;
}

export function Field({ id, label, hint, error, children, action, actionPlacement = 'adjacent', className = '' }) {
  const generatedId = useId();
  // Hubungkan label, petunjuk, dan pesan galat ke ID kontrol yang sama. #komponen
  const controlId = id ?? children.props.id ?? generatedId;
  const hintId = hint ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const description = [errorId, children.props['aria-describedby'], hintId].filter(Boolean).join(' ');
  // Tambahkan atribut aksesibilitas pada input atau select yang diberikan. #aksesibilitas
  const control = cloneElement(children, {
    id: controlId,
    className: `field-control ${children.props.className ?? ''}`,
    'aria-describedby': description || undefined,
    'aria-invalid': error ? true : children.props['aria-invalid']
  });

  return (
    <div className={`field ${className}`}>
      <label className="field-label" htmlFor={controlId}>{label}</label>
      {action ? (
        <div className="field-control-row" data-placement={actionPlacement}>{control}{action}</div>
      ) : control}
      {hint && <p className="field-hint" id={hintId}>{hint}</p>}
      {error && <p className="field-error" id={errorId}>{error}</p>}
    </div>
  );
}

export function Notice({ children, tone = 'info', role = tone === 'error' ? 'alert' : 'status', className = '' }) {
  // Tampilkan pesan dengan peran alert atau status sesuai jenisnya. #komponen #umpan-balik
  return <div className={`notice ${className}`} data-tone={tone} role={role}>{children}</div>;
}

export function StatusLabel({ children, tone = 'neutral', className = '' }) {
  return <span className={`status-label ${className}`} data-tone={tone}>{children}</span>;
}

export function LoadingIndicator() {
  // Render ikon pemuatan. Teks status berasal dari komponen pemanggil. #loading
  return <LoaderCircle className="loading-indicator" size={18} aria-hidden="true" />;
}
