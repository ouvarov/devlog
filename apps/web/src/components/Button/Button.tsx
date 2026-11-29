import type { ComponentProps, FC } from 'react'

import styles from './Button.module.scss'

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost'

type ButtonProps = ComponentProps<'button'> & {
  variant?: ButtonVariant
}

const getButtonClassName = (variant: ButtonVariant, className?: string): string =>
  [styles.button, styles[variant], className].filter(Boolean).join(' ')

const Button: FC<ButtonProps> = ({ variant = 'secondary', className, ...rest }) => (
  <button type="button" {...rest} className={getButtonClassName(variant, className)} />
)

export { Button, getButtonClassName }
export type { ButtonVariant }
