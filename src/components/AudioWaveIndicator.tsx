interface AudioWaveIndicatorProps {
  size?: 'sm' | 'md';
  tone?: 'blue' | 'white' | 'emerald';
  label?: string;
  showLabel?: boolean;
  className?: string;
}

const BAR_TONE_CLASS: Record<'blue' | 'white' | 'emerald', string> = {
  blue: 'bg-blue-700',
  white: 'bg-white',
  emerald: 'bg-emerald-600',
};

const LABEL_TONE_CLASS: Record<'blue' | 'white' | 'emerald', string> = {
  blue: 'text-blue-700',
  white: 'text-blue-50',
  emerald: 'text-emerald-700',
};

export function AudioWaveIndicator({
  size = 'sm',
  tone = 'blue',
  label = 'Speaking',
  showLabel = false,
  className = '',
}: AudioWaveIndicatorProps) {
  const heightClass = size === 'md' ? 'h-4' : 'h-3.5';
  const barWidthClass = size === 'md' ? 'w-[3px]' : 'w-[2.5px]';
  const barToneClass = BAR_TONE_CLASS[tone];
  const labelToneClass = LABEL_TONE_CLASS[tone];

  return (
    <span
      role="status"
      aria-live="polite"
      aria-label={label}
      data-testid="audio-wave-indicator"
      className={`inline-flex items-center gap-1.5 align-middle shrink-0 ${className}`}
    >
      <span
        aria-hidden="true"
        className={`inline-flex items-center gap-[2px] ${heightClass}`}
      >
        <span
          className={`audio-wave-bar audio-wave-bar-1 ${barWidthClass} h-full rounded-full ${barToneClass}`}
        />
        <span
          className={`audio-wave-bar audio-wave-bar-2 ${barWidthClass} h-full rounded-full ${barToneClass}`}
        />
        <span
          className={`audio-wave-bar audio-wave-bar-3 ${barWidthClass} h-full rounded-full ${barToneClass}`}
        />
        <span
          className={`audio-wave-bar audio-wave-bar-4 ${barWidthClass} h-full rounded-full ${barToneClass}`}
        />
      </span>
      {showLabel && (
        <span
          aria-hidden="true"
          className={`text-[10px] font-semibold tracking-wide uppercase leading-none ${labelToneClass}`}
        >
          Speaking
        </span>
      )}
    </span>
  );
}
