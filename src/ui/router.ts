export type ScreenName = 'home' | 'board' | 'drill' | 'settings' | 'analysis';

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
    active = null;
    root.replaceChildren();
    currentName = n;
    try {
      const screen = screens[n](go, params);
      active = screen;
      screen.mount(root);
    } catch (err) {
      if (n === 'home') throw err;
      console.error(err);
      active = null;
      root.replaceChildren();
      go('home');
      const notice = document.createElement('div');
      notice.className = 'notice';
      notice.textContent = 'Das hat nicht geklappt. Bitte nochmal versuchen.';
      root.prepend(notice);
    }
  };

  return { go, current: () => currentName };
}
