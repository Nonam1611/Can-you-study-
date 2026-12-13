import React, { useState } from 'react';
import { Atom, Compass, Dna, FlaskConical, Sigma } from 'lucide-react';
import { getSubjectVisual } from '../lib/subjectAssets.ts';
import { cn } from '../lib/utils.ts';

interface SubjectVisualProps {
  slug?: string;
  imageUrl?: string;
  alt: string;
  className?: string;
}

export function SubjectIcon({
  slug,
  className = 'h-5 w-5',
}: {
  slug?: string;
  className?: string;
}) {
  switch (slug) {
    case 'hoa-hoc':
      return <FlaskConical className={className} />;
    case 'toan-hoc':
      return <Sigma className={className} />;
    case 'vat-li':
      return <Atom className={className} />;
    case 'sinh-hoc':
      return <Dna className={className} />;
    default:
      return <Compass className={className} />;
  }
}

export function SubjectVisual({
  slug,
  imageUrl,
  alt,
  className,
}: SubjectVisualProps) {
  const [failed, setFailed] = useState(false);
  const visual = getSubjectVisual(slug);
  const src = imageUrl || visual.imageUrl;

  if (failed) {
    return (
      <div
        className={cn(
          'flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-100 to-slate-200 p-4 text-slate-700 dark:from-slate-800 dark:to-slate-900 dark:text-slate-200',
          className,
        )}
      >
        <SubjectIcon slug={slug} className="h-8 w-8 opacity-80" />
        <span className="text-xs font-medium">{visual.shortTag}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={cn('h-full w-full object-cover', className)}
    />
  );
}
