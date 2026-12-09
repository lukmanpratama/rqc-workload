import { useId, useState } from 'react';

import { cn } from '@/lib/utils';

import { inputClass, labelClass } from './field-styles';

interface SavedFieldProps {
  label: string;
  value: string;
  /** Dipanggil saat fokus pindah dan isinya berubah. Reject berarti belum tersimpan. */
  onSave: (value: string) => Promise<unknown>;
  required?: boolean;
  readOnly?: boolean;
  placeholder?: string;
  multiline?: boolean;
  inputMode?: 'numeric';
  maxLength?: number;
}

/** Isian yang tersimpan sendiri. Teks yang gagal disimpan tetap ada di layar. */
export function SavedField({
  label,
  value,
  onSave,
  required,
  multiline,
  readOnly,
  ...props
}: SavedFieldProps) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);

  const commit = () => {
    if (draft === null) return;
    const next = draft.trim();
    if (next === value) return setDraft(null);

    onSave(next).then(
      // Jangan buang ketikan baru yang masuk selagi menyimpan.
      () => setDraft((current) => (current?.trim() === next ? null : current)),
      () => undefined,
    );
  };

  const common = {
    id,
    readOnly,
    value: draft ?? value,
    onChange: (event: { target: { value: string } }) => setDraft(event.target.value),
    onBlur: commit,
    ...props,
  };

  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
        {required && !readOnly && <span className="text-fail"> *</span>}
      </label>
      {multiline ? (
        <textarea rows={2} className={cn(inputClass, 'py-2')} {...common} />
      ) : (
        <input
          className={inputClass}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
          }}
          {...common}
        />
      )}
    </div>
  );
}
