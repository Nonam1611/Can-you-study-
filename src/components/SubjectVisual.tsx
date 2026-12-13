import React, { useState } from 'react';
import { Atom, Compass, Dna, FlaskConical, Microscope, Sigma } from 'lucide-react';
import { getSubjectVisual } from '../lib/subjectAssets.ts';
import { cn } from '../lib/utils.ts';

interface SubjectVisualProps {
  slug?: string;
  iconKey?: string;
  imageUrl?: string | null;
  alt: string;
  loading?: 'eager' | 'lazy';
  className?: string;
}

export function SubjectIcon({
  slug,
  iconKey,
  className = 'h-5 w-5',
}: {
  slug?: string;
  iconKey?: string;
  className?: string;
}) {
  const key = iconKey || slug;
  switch (key) {
    case 'hoa-hoc':
    case 'flask':
      return <FlaskConical className={className} />;
    case 'toan-hoc':
    case 'sigma':
      return <Sigma className={className} />;
    case 'vat-li':
    case 'atom':
      return <Atom className={className} />;
    case 'sinh-hoc':
    case 'dna':
      return <Dna className={className} />;
    case 'microscope':
      return <Microscope className={className} />;
    default:
      return <Compass className={className} />;
  }
}

export function SubjectVisual({
  slug,
  iconKey,
  imageUrl,
  alt,
  loading = 'lazy',
  className,
}: SubjectVisualProps) {
  const [failed, setFailed] = useState(false);
  const visual = getSubjectVisual(slug);
  const src = imageUrl || visual.imageUrl;

  if (failed || !src) {
    return (
      <div
        className={cn(
          'flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-100 to-slate-200 p-4 text-slate-700 dark:from-slate-800 dark:to-slate-900 dark:text-slate-200',
          className,
        )}
      >
        <SubjectIcon slug={slug} iconKey={iconKey} className="h-8 w-8 opacity-80" />
        <span className="text-xs font-medium">{visual.shortTag}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={cn('h-full w-full object-cover', className)}
    />
  );
}
