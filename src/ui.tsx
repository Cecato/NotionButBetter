import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
export function Tool({
  label,
  children,
  onClick,
  active = false,
}: {
  label: string
  children: ReactNode
  onClick: () => void
  active?: boolean
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className={'tool ' + (active ? 'selected' : '')}
      onClick={onClick}
    >
      {children}
    </button>
  )
}
export function Dialog({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current
    el?.showModal()
    return () => el?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dialogBody">
        <header>
          <h2>{title}</h2>
          <Tool label="Fechar" onClick={close}>
            <X size={18} />
          </Tool>
        </header>
        {children}
      </div>
    </dialog>
  )
}
export function Inline({
  value,
  save,
  label,
  disabled,
  className = '',
  placeholder,
}: {
  value: string
  save: (v: string) => void
  label: string
  disabled?: boolean
  className?: string
  placeholder?: string
}) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (ref.current && document.activeElement !== ref.current)
      ref.current.value = value
  }, [value])
  return (
    <input
      ref={ref}
      className={'inline ' + className}
      defaultValue={value}
      aria-label={label}
      disabled={disabled}
      placeholder={placeholder}
      onBlur={(e) => {
        if (value !== e.target.value) save(e.target.value)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') {
          e.currentTarget.value = value
          e.currentTarget.blur()
        }
      }}
    />
  )
}
