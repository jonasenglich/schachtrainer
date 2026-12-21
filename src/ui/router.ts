export type ScreenName = 'home' | 'board' | 'drill' | 'settings';

export interface Screen {
  mount(root: HTMLElement): void;
  unmount(): void;
}

export type Go = (n: ScreenName, params?: unknown) => void;
export type ScreenFactory = (go: Go, params?: unknown) => Screen;

export function createRouter(
  root: HTMLElement,
  screens: Record<ScreenName, ScreenFactory>,
): { go: Go; current(): ScreenName } {
  let currentName: ScreenName = 'home';
  let active: Screen | null = null;

  const go: Go = (n, params) => {
    active?.unmount();
    root.replaceChildren();
    currentName = n;
    active = screens[n](go, params);
    active.mount(root);
  };

  return { go, current: () => currentName };
}
