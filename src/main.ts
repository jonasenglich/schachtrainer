import './styles.css';
import { createRouter } from './ui/router';
import { homeScreen } from './ui/homeScreen';
import { boardScreen } from './ui/boardScreen';
import { drillScreen } from './ui/drillScreen';
import { settingsScreen } from './ui/settingsScreen';
import type { DrillMode } from './drills/coordDrill';

const app = document.querySelector<HTMLDivElement>('#app')!;
const router = createRouter(app, {
  home: (go) => homeScreen(go),
  board: (go) => boardScreen(go),
  drill: (go, params) => drillScreen(go, (params as { mode: DrillMode }) ?? { mode: 'find' }),
  settings: (go) => settingsScreen(go),
});
router.go('home');
