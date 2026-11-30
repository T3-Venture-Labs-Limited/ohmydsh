// Chip and ChipSelect: the composer's chip look (28px, radius sm, 13/20 medium label-secondary, hover fill, optional
// chevron, icon slot, selected state) from DSH's InputBar tool row. ChipSelect pairs a chip with a Menu (short lists)
// or a Combobox (searchable lists) and shows the chosen value on the chip.
import { forwardRef } from 'react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Combobox } from './Combobox.tsx'
import type { ComboboxOption } from './Combobox.tsx'
import { cx } from './cx.ts'
import { IconChevronDown } from './icons.tsx'
import { Menu } from './Menu.tsx'
import type { PopoverAlign, PopoverSide } from './Popover.tsx'

export type ChipProps = {
  /** Leading 14-16px icon node. */
  icon?: ReactNode
  /** Show the trailing chevron (a chip that opens a popup). */
  chevron?: boolean
  /**
   * Emphasised state: a value is set, or a toggle chip is on. Toggles pass `aria-pressed` and get `is-selected` (a chosen filter);
   * a chip that merely shows a value gets `is-valued`, so look themes that colour every "selected" control do not light it up.
   */
  selected?: boolean
  className?: string | undefined
  children?: ReactNode
} & ButtonHTMLAttributes<HTMLButtonElement>

/** Composer-style chip button. `type` defaults to "button"; while its popup is open (`aria-expanded`) it keeps the hover fill. */
export const Chip = forwardRef<HTMLButtonElement, ChipProps>(function Chip({ icon, chevron = false, selected = false, className, children, ...rest }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      className={cx('dk-chip', chevron && 'dk-chip--chevron', selected && (rest['aria-pressed'] === undefined ? 'is-valued' : 'is-selected'), className)}
      data-selected={selected ? '' : undefined}
      {...rest}
    >
      {icon != null && <span className="dk-chip__icon">{icon}</span>}
      {children != null && <span className="dk-chip__label">{children}</span>}
      {chevron && <IconChevronDown className="dk-chip__chevron" size={12} />}
    </button>
  )
})

export interface ChipSelectOption<V extends string = string> extends ComboboxOption {
  value: V
  icon?: ReactNode
  description?: ReactNode
}

export interface ChipSelectProps<V extends string> {
  value: V | undefined
  onChange: (value: V) => void
  options: readonly ChipSelectOption<V>[]
  /** What the chip controls ("Aspect ratio"); becomes part of its accessible name and the popup's name. */
  label: string
  /** Leading icon of the chip. */
  icon?: ReactNode
  /** Shown when nothing is selected. */
  placeholder?: string
  /** Custom chip content for the selected option. */
  renderValue?: (option: ChipSelectOption<V>) => ReactNode
  /** Use a searchable list (Combobox) instead of a menu. */
  searchable?: boolean
  side?: PopoverSide
  align?: PopoverAlign
  disabled?: boolean
  /** Popup width for the searchable list (default 320). */
  width?: number | string
  className?: string | undefined
  /** Body of a searchable popup row; defaults to the label. */
  renderOption?: (option: ChipSelectOption<V>, state: { active: boolean; selected: boolean }) => ReactNode
  optionHeight?: number | ((option: ChipSelectOption<V>) => number)
  footer?: ReactNode
}

export function ChipSelect<V extends string>({
  value, onChange, options, label, icon, placeholder = 'Select', renderValue, searchable = false, side = 'top', align = 'start',
  disabled = false, width, className, renderOption, optionHeight, footer,
}: ChipSelectProps<V>) {
  const selected = options.find((option) => option.value === value)
  const shown = selected === undefined ? placeholder : renderValue?.(selected) ?? selected.label
  const name = `${label}: ${selected?.label ?? placeholder}`
  const chip = (
    <Chip icon={icon ?? selected?.icon} chevron selected={selected !== undefined} disabled={disabled} aria-label={name} className={className}>
      {shown}
    </Chip>
  )
  if (searchable) {
    return (
      <Combobox<ChipSelectOption<V>>
        options={options}
        value={value}
        label={label}
        side={side}
        align={align}
        {...(width === undefined ? {} : { width })}
        {...(renderOption === undefined ? {} : { renderOption })}
        {...(optionHeight === undefined ? {} : { optionHeight })}
        {...(footer === undefined ? {} : { footer })}
        onChange={(next) => onChange(next as V)}
      >
        {chip}
      </Combobox>
    )
  }
  return (
    <Menu
      label={label}
      side={side}
      align={align}
      items={options.map((option) => ({
        id: option.value,
        label: option.label,
        kind: 'radio' as const,
        checked: option.value === value,
        ...(option.icon === undefined ? {} : { icon: option.icon }),
        ...(option.description === undefined ? {} : { description: option.description }),
        ...(option.disabled === undefined ? {} : { disabled: option.disabled }),
      }))}
      onSelect={(id) => onChange(id as V)}
    >
      {chip}
    </Menu>
  )
}
