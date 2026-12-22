import './styles.css';
import { createRouter } from './ui/router';
import { homeScreen } from './ui/homeScreen';
import { boardScreen } from './ui/boardScreen';
import { drillScreen } from './ui/drillScreen';
import { settingsScreen } from './ui/settingsScreen';
import { analysisScreen } from './ui/analysisScreen';
import type { AnalysisParams } from './ui/analysisPosition';
import { playScreen } from './ui/playScreen';
import { openingsScreen } from './ui/openingsScreen';
import { openingLearnScreen } from './ui/openingLearnScreen';
import { openingPracticeScreen } from './ui/openingPracticeScreen';
import type { DrillMode } from './drills/coordDrill';

const app = document.querySelector<HTMLDivElement>('#app')!;
const router = createRouter(app, {
  home: (go) => homeScreen(go),
  board: (go) => boardScreen(go),
  drill: (go, params) => drillScreen(go, (params as { mode: DrillMode }) ?? { mode: 'find' }),
  settings: (go) => settingsScreen(go),
  analysis: (go, params) => analysisScreen(go, params as AnalysisParams | undefined),
  play: (go, params) => playScreen(go, params as { moves?: string[] } | undefined),
  openings: (go) => openingsScreen(go),
  'opening-learn': (go, params) => openingLearnScreen(go, params as { id: string }),
  'opening-practice': (go, params) => openingPracticeScreen(go, params as { id: string; side: 'white' | 'black' }),
});
router.go('home');
