import { forwardRef, useState } from 'react';
import Icon from '../../../components/icons';
import Input from '../../../components/Input';

const PasswordInput = forwardRef(function PasswordInput({ label = 'Password', ...rest }, ref) {
  const [visible, setVisible] = useState(false);

  return (
    <Input
      ref={ref}
      label={label}
      type={visible ? 'text' : 'password'}
      leadingIcon={<Icon name="lock" className="h-4 w-4" />}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((value) => !value)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
        >
          <Icon name={visible ? 'eyeOff' : 'eye'} className="h-4 w-4" />
        </button>
      }
      {...rest}
    />
  );
});

export default PasswordInput;
