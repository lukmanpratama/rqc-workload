import { type ComponentProps, useState } from 'react';

import { inputClass } from '@/components/forms/field-styles';
import { EyeIcon, EyeOffIcon } from '@/components/ui/icons';
import { cn } from '@/lib/utils';

/** Input password dengan tombol untuk melihat isinya. */
export function PasswordInput(props: Omit<ComponentProps<'input'>, 'type' | 'className'>) {
  const [shown, setShown] = useState(false);

  return (
    <div className="relative">
      <input
        {...props}
        type={shown ? 'text' : 'password'}
        className={cn(inputClass, 'pr-11')}
        autoCapitalize="none"
        spellCheck={false}
      />
      <button
        type="button"
        aria-label={shown ? 'Sembunyikan password' : 'Lihat password'}
        aria-pressed={shown}
        onClick={() => setShown((value) => !value)}
        className="text-muted absolute inset-y-0 right-0 flex w-11 items-center justify-center"
      >
        {shown ? <EyeOffIcon className="size-5" /> : <EyeIcon className="size-5" />}
      </button>
    </div>
  );
}
