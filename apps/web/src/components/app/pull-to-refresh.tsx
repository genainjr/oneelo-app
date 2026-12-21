'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDown, Loader2 } from 'lucide-react';

type PullState = 'idle' | 'pulling' | 'ready' | 'refreshing';

const PULL_THRESHOLD = 64;
const MAX_PULL_DISTANCE = 96;
const DEADZONE_PX = 8;
const REFRESH_HOLD_MS = 650;

function isTouchCapableDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(pointer: coarse)').matches ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0
  );
}

function hasOpenModal(): boolean {
  if (typeof document === 'undefined') return false;
  return Boolean(
    document.querySelector('[role="dialog"], [aria-modal="true"]'),
  );
}

function hasScrolledInnerContainer(
  target: EventTarget | null,
  root: HTMLElement,
): boolean {
  let el = target instanceof HTMLElement ? target : null;
  while (el && el !== root) {
    if (el.scrollTop > 0) {
      return true;
    }
    el = el.parentElement;
  }
  return false;
}

interface PullToRefreshProps {
  scrollContainerRef: RefObject<HTMLElement | null>;
  onRefresh?: () => Promise<unknown> | void;
}

export function PullToRefresh({
  scrollContainerRef,
  onRefresh,
}: PullToRefreshProps) {
  const router = useRouter();
  const [pullState, setPullState] = useState<PullState>('idle');
  const [pullDistance, setPullDistance] = useState(0);

  const stateRef = useRef<PullState>('idle');
  const startYRef = useRef<number | null>(null);
  const startXRef = useRef<number | null>(null);
  const isTrackingRef = useRef(false);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const updateState = (next: PullState) => {
    stateRef.current = next;
    setPullState(next);
  };

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || !isTouchCapableDevice()) return;

    const resetGesture = () => {
      startYRef.current = null;
      startXRef.current = null;
      isTrackingRef.current = false;
      if (stateRef.current !== 'refreshing') {
        updateState('idle');
        setPullDistance(0);
      }
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (stateRef.current === 'refreshing') return;
      if (e.touches.length !== 1) return;
      if (container.scrollTop > 0) return;
      if (hasOpenModal()) return;
      if (hasScrolledInnerContainer(e.target, container)) return;

      startYRef.current = e.touches[0].clientY;
      startXRef.current = e.touches[0].clientX;
      isTrackingRef.current = true;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!isTrackingRef.current || startYRef.current === null || startXRef.current === null) {
        return;
      }
      if (stateRef.current === 'refreshing') return;

      if (container.scrollTop > 0) {
        resetGesture();
        return;
      }

      const currentY = e.touches[0].clientY;
      const currentX = e.touches[0].clientX;
      const dy = currentY - startYRef.current;
      const dx = currentX - startXRef.current;

      // Ignore upward swipes or predominantly horizontal gestures
      if (dy <= 0 || (stateRef.current === 'idle' && Math.abs(dx) > Math.abs(dy))) {
        if (stateRef.current !== 'idle') {
          updateState('idle');
          setPullDistance(0);
        }
        return;
      }

      if (dy < DEADZONE_PX && stateRef.current === 'idle') {
        return;
      }

      // Prevent native overscroll bounce while actively pulling down at scrollTop === 0
      if (e.cancelable) {
        e.preventDefault();
      }

      const damped = Math.min((dy - DEADZONE_PX) * 0.45, MAX_PULL_DISTANCE);
      setPullDistance(damped);
      updateState(damped >= PULL_THRESHOLD ? 'ready' : 'pulling');
    };

    const handleTouchEnd = () => {
      if (!isTrackingRef.current) return;
      startYRef.current = null;
      startXRef.current = null;
      isTrackingRef.current = false;

      if (stateRef.current === 'ready') {
        updateState('refreshing');
        setPullDistance(52);

        router.refresh();
        window.dispatchEvent(new CustomEvent('oneelo:pull-to-refresh'));
        if (onRefresh) {
          void Promise.resolve(onRefresh()).catch(() => undefined);
        }

        if (refreshTimerRef.current) {
          clearTimeout(refreshTimerRef.current);
        }
        refreshTimerRef.current = setTimeout(() => {
          updateState('idle');
          setPullDistance(0);
        }, REFRESH_HOLD_MS);
      } else {
        updateState('idle');
        setPullDistance(0);
      }
    };

    container.addEventListener('touchstart', handleTouchStart, { passive: true });
    container.addEventListener('touchmove', handleTouchMove, { passive: false });
    container.addEventListener('touchend', handleTouchEnd, { passive: true });
    container.addEventListener('touchcancel', resetGesture, { passive: true });

    return () => {
      container.removeEventListener('touchstart', handleTouchStart);
      container.removeEventListener('touchmove', handleTouchMove);
      container.removeEventListener('touchend', handleTouchEnd);
      container.removeEventListener('touchcancel', resetGesture);
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
      }
    };
  }, [scrollContainerRef, router, onRefresh]);

  if (pullState === 'idle' && pullDistance === 0) {
    return null;
  }

  const label =
    pullState === 'refreshing'
      ? 'Atualizando...'
      : pullState === 'ready'
        ? 'Solte para atualizar'
        : 'Puxe para atualizar';

  return (
    <div
      aria-live="polite"
      className="flex items-center justify-center overflow-hidden text-xs font-medium text-muted-foreground transition-[height,opacity] duration-200 ease-out select-none"
      style={{
        height: `${pullDistance}px`,
        opacity: Math.min(pullDistance / 32, 1),
      }}
    >
      <div className="flex items-center gap-2 py-2">
        {pullState === 'refreshing' ? (
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
        ) : (
          <ArrowDown
            className={`h-4 w-4 transition-transform duration-200 ${
              pullState === 'ready' ? 'rotate-180 text-primary' : ''
            }`}
          />
        )}
        <span>{label}</span>
      </div>
    </div>
  );
}
