import React from 'react';
import { cn } from '@/core/utils/cn';
import './miratoSpinner.css';

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  rounded?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
  shimmer?: boolean;
}

const radiusStyles = {
  sm: 'rounded-sm',
  md: 'rounded-lg',
  lg: 'rounded-xl',
  xl: 'rounded-2xl',
  full: 'rounded-full',
};

/**
 * Borderless warm tonal Skeleton loader with GPU-composited shimmer sweep.
 * Follows Mirato surface elevation without outline borders (AP-009).
 */
export const Skeleton: React.FC<SkeletonProps> = ({
  className,
  rounded = 'md',
  shimmer = false,
  ...props
}) => {
  return (
    <div
      role="status"
      aria-label="Loading..."
      className={cn(
        'bg-[var(--surface-card)]',
        shimmer ? 'relative overflow-hidden mirato-skeleton-shimmer' : 'animate-pulse',
        radiusStyles[rounded],
        className
      )}
      {...props}
    />
  );
};

export default Skeleton;
