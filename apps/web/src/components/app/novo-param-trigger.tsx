'use client';

import { Suspense, useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';

function NovoParamReader({
  enabled,
  onTrigger,
}: {
  enabled: boolean;
  onTrigger: () => void;
}) {
  const searchParams = useSearchParams();
  const handledRef = useRef(false);

  useEffect(() => {
    if (!enabled || handledRef.current) return;
    if (searchParams.get('novo') === '1') {
      handledRef.current = true;
      onTrigger();
    }
  }, [enabled, onTrigger, searchParams]);

  return null;
}

export function NovoParamTrigger({
  enabled = true,
  onTrigger,
}: {
  enabled?: boolean;
  onTrigger: () => void;
}) {
  return (
    <Suspense fallback={null}>
      <NovoParamReader enabled={enabled} onTrigger={onTrigger} />
    </Suspense>
  );
}
