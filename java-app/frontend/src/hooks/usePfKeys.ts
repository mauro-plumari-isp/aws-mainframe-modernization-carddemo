import { useEffect } from 'react';

export interface PfKeyHandlers {
  onEnter?: () => void;
  onF3?: () => void;
  onF4?: () => void;
  onF5?: () => void;
  onF7?: () => void;
  onF8?: () => void;
  onF12?: () => void;
}

export function usePfKeys(handlers: PfKeyHandlers): void {
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;

      switch (event.key) {
        case 'F3':
          if (handlers.onF3) {
            event.preventDefault();
            handlers.onF3();
          }
          break;
        case 'F4':
          if (handlers.onF4) {
            event.preventDefault();
            handlers.onF4();
          }
          break;
        case 'F5':
          if (handlers.onF5) {
            event.preventDefault();
            handlers.onF5();
          }
          break;
        case 'F7':
          if (handlers.onF7) {
            event.preventDefault();
            handlers.onF7();
          }
          break;
        case 'F8':
          if (handlers.onF8) {
            event.preventDefault();
            handlers.onF8();
          }
          break;
        case 'F12':
          if (handlers.onF12) {
            event.preventDefault();
            handlers.onF12();
          }
          break;
        case 'Enter': {
          const target = event.target as HTMLElement | null;
          const tag = target?.tagName?.toLowerCase();
          if (tag === 'button' || tag === 'a' || tag === 'textarea') {
            return;
          }
          if (handlers.onEnter) {
            event.preventDefault();
            handlers.onEnter();
          }
          break;
        }
        default:
          break;
      }
    };

    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, [handlers]);
}
