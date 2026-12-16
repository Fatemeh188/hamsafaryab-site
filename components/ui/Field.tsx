import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { Icon, type IconName } from "./Icon";

interface FieldShellProps {
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  id: string;
  children: ReactNode;
}

/** پوسته‌ی مشترک فیلدها: برچسب، راهنما و خطا (با aria-describedby به فیلد وصل می‌شود) */
export function FieldShell({ label, hint, error, required, id, children }: FieldShellProps) {
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
        {required ? (
          <span className="field-required" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>
      {children}
      {hint && !error ? (
        <p className="field-hint" id={`${id}-hint`}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p className="field-error" id={`${id}-error`} role="alert">
          <Icon name="alert" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}

function describedBy(id: string, hint?: string, error?: string): string | undefined {
  if (error) return `${id}-error`;
  if (hint) return `${id}-hint`;
  return undefined;
}

interface BaseProps {
  label: string;
  hint?: string;
  error?: string;
  icon?: IconName;
}

export type TextFieldProps = BaseProps & Omit<InputHTMLAttributes<HTMLInputElement>, "id">;

export function TextField({ label, hint, error, icon, required, ...rest }: TextFieldProps) {
  const id = useId();
  return (
    <FieldShell label={label} hint={hint} error={error} required={required} id={id}>
      <div className="control" data-invalid={error ? "true" : undefined}>
        {icon ? (
          <span className="control-adornment">
            <Icon name={icon} />
          </span>
        ) : null}
        <input
          id={id}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, hint, error)}
          {...rest}
        />
      </div>
    </FieldShell>
  );
}

export type SelectFieldProps = BaseProps &
  Omit<SelectHTMLAttributes<HTMLSelectElement>, "id"> & {
    options: ReadonlyArray<{ value: string; label: string; disabled?: boolean }>;
    placeholder?: string;
  };

export function SelectField({ label, hint, error, icon, required, options, placeholder, ...rest }: SelectFieldProps) {
  const id = useId();
  return (
    <FieldShell label={label} hint={hint} error={error} required={required} id={id}>
      <div className="control" data-invalid={error ? "true" : undefined}>
        {icon ? (
          <span className="control-adornment">
            <Icon name={icon} />
          </span>
        ) : null}
        <select
          id={id}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, hint, error)}
          {...rest}
        >
          {placeholder ? (
            <option value="" disabled={required}>
              {placeholder}
            </option>
          ) : null}
          {options.map((o) => (
            <option key={o.value} value={o.value} disabled={o.disabled}>
              {o.label}
            </option>
          ))}
        </select>
        <Icon name="chevron-down" className="control-chevron" />
      </div>
    </FieldShell>
  );
}

export type TextAreaFieldProps = BaseProps & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id">;

export function TextAreaField({ label, hint, error, icon, required, ...rest }: TextAreaFieldProps) {
  const id = useId();
  return (
    <FieldShell label={label} hint={hint} error={error} required={required} id={id}>
      <div className="control control-textarea" data-invalid={error ? "true" : undefined}>
        {icon ? (
          <span className="control-adornment" style={{ alignItems: "start", paddingBlockStart: 14 }}>
            <Icon name={icon} />
          </span>
        ) : null}
        <textarea
          id={id}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, hint, error)}
          {...rest}
        />
      </div>
    </FieldShell>
  );
}
