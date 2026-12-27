import type { ComponentPropsWithoutRef } from 'react'
import type { LucideIcon } from 'lucide-react'

type ButtonProps = ComponentPropsWithoutRef<'button'> & {
  variant?: 'primary' | 'secondary' | 'quiet' | 'icon'
  tone?: 'default' | 'favorite' | 'negative'
}

export function Button({
  variant = 'primary', tone = 'default', className = '', type = 'button', ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`btn btn-${variant} ${className}`}
      data-tone={tone}
      {...props}
    />
  )
}

type IconButtonProps = Omit<ButtonProps, 'variant' | 'children'> & {
  label: string
  icon: LucideIcon
}

export function IconButton({ label, icon: Icon, ...props }: IconButtonProps) {
  return (
    <Button variant="icon" aria-label={label} title={label} {...props}>
      <Icon aria-hidden="true" size={20} />
    </Button>
  )
}
