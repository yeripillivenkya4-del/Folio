import React from 'react'

interface BrandLogoProps {
  size?: 'xs' | 'sm' | 'md'
  className?: string
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 'sm', className = '' }) => {
  const dims =
    size === 'xs'
      ? 'w-6 h-6 rounded-lg'
      : size === 'md'
      ? 'w-9 h-9 rounded-xl'
      : 'w-7 h-7 rounded-lg'

  const iconDims =
    size === 'xs' ? 'w-3.5 h-3.5' : size === 'md' ? 'w-5 h-5' : 'w-4 h-4'

  return (
    <div
      className={`${dims} bg-accent text-accent-contrast flex items-center justify-center shadow-sm flex-shrink-0 ${className}`}
      aria-hidden="true"
    >
      {/* Geometric Quill & Fountain Nib */}
      <svg
        viewBox="0 0 24 24"
        className={iconDims}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* Outer architectural nib silhouette */}
        <path d="M12 2.75L18.5 11.25L15.75 18.25H8.25L5.5 11.25L12 2.75Z" />
        {/* Nib collar / base */}
        <path d="M8.5 21.25H15.5" />
        {/* Quill split */}
        <path d="M12 2.75V11.25" />
        {/* Breather hole */}
        <circle cx="12" cy="12.75" r="1.25" fill="currentColor" stroke="none" />
      </svg>
    </div>
  )
}
