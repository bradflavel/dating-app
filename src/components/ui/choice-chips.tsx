"use client";
import type { ReactNode } from "react";

type Option = { value: string; label: string };

type Common = {
  name: string;
  legend: string;
  /** Shown after the legend, e.g. an InfoTip. */
  legendExtra?: ReactNode;
  hint?: string;
  options: readonly Option[];
  error?: string;
  /** Visually hides options (e.g. filtered by a search) while keeping them in the form. */
  isHidden?: (option: Option) => boolean;
};

type SingleProps = Common & {
  multiple?: false;
  value: string | null;
  onChange: (value: string) => void;
};

type MultipleProps = Common & {
  multiple: true;
  value: readonly string[];
  onChange: (value: string[]) => void;
  max?: number;
};

/**
 * Chip-styled radio buttons or checkboxes (Figma "Chip"). Native inputs keep keyboard and
 * screen-reader behaviour; the chip styling comes from the input's checked state.
 */
export function ChoiceChips(props: SingleProps | MultipleProps) {
  const { name, legend, legendExtra, hint, options, error, isHidden } = props;
  const errorId = error ? `${name}-error` : undefined;

  const isChecked = (v: string) => (props.multiple ? props.value.includes(v) : props.value === v);

  const atMax = props.multiple && props.max !== undefined && props.value.length >= props.max;

  function toggle(v: string) {
    if (props.multiple) {
      const next = props.value.includes(v)
        ? props.value.filter((x) => x !== v)
        : [...props.value, v];
      props.onChange(next);
    } else {
      props.onChange(v);
    }
  }

  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={errorId}>
      <legend className="text-label-s text-fg-muted mb-2 flex items-center gap-2 font-semibold">
        {legend}
        {legendExtra}
      </legend>
      {hint && <p className="text-body-s text-fg-subtle -mt-1 mb-1">{hint}</p>}
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const checked = isChecked(o.value);
          const disabled = !checked && atMax;
          return (
            <label
              key={o.value}
              hidden={isHidden?.(o)}
              className="border-border bg-surface text-fg has-checked:border-border-brand has-checked:bg-brand-subtle has-checked:text-fg-brand has-focus-visible:ring-border-brand has-disabled:text-fg-subtle cursor-pointer rounded-full border px-3.5 py-2 text-sm font-semibold transition-colors select-none has-focus-visible:ring-2 has-disabled:cursor-not-allowed has-disabled:opacity-60"
            >
              <input
                type={props.multiple ? "checkbox" : "radio"}
                name={name}
                value={o.value}
                checked={checked}
                disabled={disabled}
                onChange={() => toggle(o.value)}
                className="sr-only"
              />
              {checked && props.multiple ? "✓ " : ""}
              {o.label}
            </label>
          );
        })}
      </div>
      {error && (
        <p id={errorId} role="alert" className="text-fg-danger text-body-s">
          {error}
        </p>
      )}
    </fieldset>
  );
}
