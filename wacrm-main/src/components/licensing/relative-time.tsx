'use client';

import { useTranslations } from 'next-intl';

import { formatRelativeTime } from '@/lib/licensing/license-status';

export function RelativeTime({ value }: { value: string | null }) {
  const t = useTranslations('RelativeTime');

  return (
    <>
      {formatRelativeTime(
        value,
        new Date(),
        ({ unit, value: amount }) =>
          unit === 's'
            ? t('timeS', { sec: amount })
            : unit === 'm'
              ? t('timeM', { min: amount })
              : unit === 'h'
                ? t('timeH', { hr: amount })
                : t('timeD', { day: amount }),
        t('never'),
      )}
    </>
  );
}
