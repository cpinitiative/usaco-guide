import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';

// This is shared by all components (instead of being component state) so that
// components that first mount while printing, such as a code block inside of a
// collapsed spoiler, also know that the page is being printed.
let isPrinting = false;
const listeners = new Set<() => void>();

const setIsPrinting = (value: boolean) => {
  isPrinting = value;
  // The browser captures the page as soon as the beforeprint handlers return,
  // so the DOM has to be updated synchronously.
  flushSync(() => listeners.forEach(listener => listener()));
};

if (typeof window !== 'undefined') {
  window.addEventListener('beforeprint', () => setIsPrinting(true));
  window.addEventListener('afterprint', () => setIsPrinting(false));
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/**
 * Returns true while the page is being printed. Use this for content that isn't
 * in the DOM until it's expanded; otherwise prefer Tailwind's `print:` variant.
 */
export default function useIsPrinting(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => isPrinting,
    () => false
  );
}
