import { Game3D } from './Game3D.js';
import { Settings3D } from './core/Settings3D.js';
import { Audio3D } from './core/Audio3D.js';

const params = new URLSearchParams(window.location.search);
const autotest = params.has('autotest') || window.location.hash.includes('autotest');

const settings = new Settings3D();
const audio = new Audio3D();
const game = new Game3D({
  canvas: document.getElementById('game'),
  settings,
  audio
});

window.LightingDash = {
  game,
  settings,
  audio,
  runSelfTest: () => game.runSelfTest()
};

function reportAutotestFailure(error) {
  const result = {
    pass: false,
    checks: [],
    errors: [error?.message || String(error)],
    at: new Date().toISOString()
  };
  window.__LIGHTING_DASH_TEST_RESULT__ = result;
}

game.boot().then(() => {
  if (autotest) {
    setTimeout(() => {
      if (game.state === 'error') {
        reportAutotestFailure(new Error('The 3D build failed to start.'));
        return;
      }
      game.runSelfTest().catch((error) => reportAutotestFailure(error));
    }, 350);
  }
}).catch((error) => {
  if (autotest) reportAutotestFailure(error);
  else game._fail(error, false);
});