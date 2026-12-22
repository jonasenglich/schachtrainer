export type ScreenName = 'home' | 'board' | 'drill' | 'settings' | 'analysis'
  | 'play' | 'openings' | 'opening-learn' | 'opening-practice';

export interface Screen {
  mount(root: HTMLElement): void;
  unmount(): void;
}

export type Go = (n: ScreenName, params?: unknown) => void;
export type ScreenFactory = (go: Go, params?: unknown) => Screen;

function safeUnmount(screen: Screen | null): void {
  try {
    screen?.unmount();
  } catch (err) {
    console.error(err);
  }
}

export function createRouter(
  root: HTMLElement,
  screens: Record<ScreenName, ScreenFactory>,
): { go: Go; current(): ScreenName } {
  let currentName: ScreenName = 'home';
  let active: Screen | null = null;

  const go: Go = (n, params) => {
    safeUnmount(active);
    active = null;
    root.replaceChildren();
    currentName = n;
    try {
      const screen = screens[n](go, params);
      active = screen;
      screen.mount(root);
    } catch (err) {
      safeUnmount(active);
      active = null;
      if (n === 'home') throw err;
      console.error(err);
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
