// Builds the drawn cars of the card: runs the generators in tools/cars and
// writes their output between the markers of tesla-dashboard.js.
//   node tools/build_cars.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { drawingParts } from './cars/threequarter.mjs';
import { topParts } from './cars/top.mjs';

const target = new URL('../custom_components/tesla_dashboard/frontend/tesla-dashboard.js', import.meta.url);
const BEGIN = '// <generated:cars>';
const END = '// </generated:cars>';

// Same colours for every drawing: the card sets --paint, these are only fallbacks.
const art = {};
for (const [name, model] of [['model_3', 'model3'], ['model_y', 'modely']]) {
  art[name] = { threeQuarter: drawingParts(model, '#e5e7ea'), top: topParts(model, '#e5e7ea') };
}
// Shorter: keep the defs once per view.
const block =
  BEGIN + ' (tools/build_cars.mjs: do not edit by hand)\n' +
  'const CAR_ART = ' + JSON.stringify(art) + ';\n' +
  END;
let source = readFileSync(target, 'utf8');
const i = source.indexOf(BEGIN);
const j = source.indexOf(END);
if (i < 0 || j < 0) throw new Error('markers not found in tesla-dashboard.js');
source = source.slice(0, i) + block + source.slice(j + END.length);
writeFileSync(target, source);
console.log('CAR_ART: ' + (block.length / 1024).toFixed(0) + ' KB');
