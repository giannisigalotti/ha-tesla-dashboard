import { openings } from './openings.mjs';

const p = (d, fill, rest = '') => '<path d="' + d + '" fill="' + fill + '" ' + rest + '/>';
const line = (d, color, width = 0.7, opacity = 1) =>
  p(d, 'none', 'stroke="' + color + '" stroke-width="' + width + '" opacity="' + opacity + '" stroke-linecap="round" stroke-linejoin="round"');
const ref = (name) => 'url(#' + name + ')';

function gradient(id, start, end, stops) {
  return '<linearGradient id="' + id + '" x1="' + start[0] + '" y1="' + start[1] + '" x2="' + end[0] + '" y2="' + end[1] + '">' +
    stops.map(([offset, color]) => '<stop offset="' + offset + '" stop-color="' + color + '"/>').join('') + '</linearGradient>';
}

function defs(color) {
  const b = 'var(--paint, ' + color + ')';
  const light = (n) => 'color-mix(in srgb,' + b + ',white ' + n + '%)';
  const shade = (n) => 'color-mix(in srgb,' + b + ',#0d1016 ' + n + '%)';
  return '<defs>' +
    gradient('body', ['35%', '0%'], ['65%', '100%'], [[0, light(56)], [.38, light(20)], [.66, b], [1, shade(40)]]) +
    gradient('hood', ['75%', '0%'], ['24%', '100%'], [[0, shade(17)], [.36, light(31)], [.74, light(20)], [1, b]]) +
    gradient('side', ['15%', '4%'], ['67%', '97%'], [[0, light(42)], [.32, light(19)], [.52, b], [.74, shade(29)], [.91, shade(53)], [1, shade(23)]]) +
    gradient('nose', ['30%', '0%'], ['17%', '100%'], [[0, light(38)], [.26, light(19)], [.55, b], [.79, shade(41)], [.88, shade(49)], [1, light(13)]]) +
    gradient('sill', ['0%', '100%'], ['52%', '0%'], [[0, shade(63)], [.4, shade(38)], [.67, light(23)], [1, shade(38)]]) +
    gradient('trim', ['35%', '0%'], ['65%', '100%'], [[0, light(62)], [.54, light(17)], [1, shade(33)]]) +
    gradient('glass', ['18%', '4%'], ['55%', '100%'], [[0, '#9ca7b4'], [.12, '#5d6672'], [.34, '#253039'], [.65, '#14191f'], [1, '#222831']]) +
    gradient('glassSide', ['30%', '0%'], ['65%', '100%'], [[0, '#66737f'], [.29, '#3f4a54'], [.74, '#22292e'], [1, '#4b535b']]) +
    gradient('lens', ['12%', '0%'], ['75%', '100%'], [[0, '#adb8c2'], [.31, '#56636f'], [.54, '#161b21'], [.78, '#323c46'], [1, '#10151b']]) +
    gradient('tyre', ['0%', '12%'], ['90%', '88%'], [[0, '#24292e'], [.36, '#101316'], [.74, '#0b0d0f'], [1, '#33373b']]) +
    gradient('metal', ['16%', '0%'], ['74%', '100%'], [[0, '#e1e4e6'], [.25, '#9ca4ab'], [.56, '#5e6770'], [.8, '#b8bec2'], [1, '#626970']]) +
    '<radialGradient id="shadow"><stop stop-color="#000" stop-opacity=".85"/><stop offset=".58" stop-color="#000" stop-opacity=".48"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>' +
    '</defs>';
}

function wheel(x, y, rx, ry, offset, turbine) {
  const spokes = [];
  const count = turbine ? 7 : 10;
  for (let i = 0; i < count; i++) {
    const angle = 360 * i / count;
    const shape = turbine ? 'M-.17 .09Q-.36-.28-.27-.72L-.09-.83Q-.04-.54 .16-.16L.11 .04Z' :
      'M-.15 .05L-.22-.69L-.14-.83L-.03-.8L.09-.13L.14 .06Z';
    spokes.push(p(shape, ref('metal'), 'transform="rotate(' + angle + ')" stroke="#14181d" stroke-width=".023"'));
  }
  return '<g transform="translate(' + x + ' ' + y + ') skewX(-13) scale(' + rx + ' ' + ry + ')">' +
    '<ellipse cx="-' + offset + '" rx="1.08" ry="1.01" fill="#121416"/>' +
    '<circle r="1" fill="' + ref('tyre') + '" stroke="#12151a" stroke-width=".025"/>' +
    '<circle r=".914" fill="none" stroke="#636971" stroke-width=".014" opacity=".58"/>' +
    '<circle r=".82" fill="#393e45" stroke="#81888d" stroke-width=".027"/>' +
    '<circle r=".72" fill="#1e252a"/><circle r=".54" fill="none" stroke="#9ba0a2" stroke-width=".065" opacity=".48"/>' +
    spokes.join('') +
    '<circle r=".237" fill="' + ref('metal') + '" stroke="#363c42" stroke-width=".04"/>' +
    '<circle r=".095" fill="#30363b"/><path d="M-.06-.01H.06M0-.055V.06" stroke="#9da7af" stroke-width=".016"/>' +
    '</g>';
}

const cars = {
  model3: {
    body: 'M162 256 C157 243 159 226 168 212 C179 192 208 178 234 164 C253 151 270 129 310 109 C347 89 371 86 413 89 C460 91 493 98 509 108 C524 117 529 132 530 155 Q533 173 522 187 C521 172 516 161 503 166 C489 170 480 185 476 207 L348 272 C350 249 344 231 328 235 C311 237 298 252 293 294 Q287 303 260 301 C223 301 186 288 168 272 Q160 266 162 256Z',
    side: 'M296 240 C331 225 343 207 356 197 C403 183 456 167 494 139 C507 130 513 119 511 111 Q530 120 530 154 Q532 172 522 187 C521 172 516 161 503 166 C489 170 480 185 476 207 L348 272 C350 247 345 230 328 235 Q309 238 300 253Z',
    rocker: 'M349 259 C388 241 435 224 477 197 L476 207 L348 272Z',
    hood: 'M164 220 C177 197 213 177 234 165 C258 183 292 199 348 199 C332 212 314 221 303 226 C267 250 245 260 223 249 C202 242 178 235 164 220Z',
    fascia: 'M164 217 C166 238 191 243 222 251 C240 256 261 255 290 240 Q305 231 312 226 C304 239 294 257 293 277 L292 294 Q287 301 264 301 C222 300 184 285 168 272 Q155 263 160 246 C158 236 160 223 164 217Z',
    bumper: 'M165 249 C187 263 207 269 239 275 L255 283 Q248 287 227 281 C201 275 178 267 165 258 Q161 253 165 249Z',
    vent: 'M247 274 C259 276 271 276 281 274 L280 282 Q275 289 262 288 L244 288 Q264 285 271 281 Q256 280 247 274Z',
    crease: 'M355 230 C406 217 439 197 474 182 C459 197 415 225 357 244Z',
    glass: 'M232 166 C257 146 274 126 316 105 C353 87 382 87 424 91 C459 93 479 98 495 105 C454 103 420 114 397 131 C372 150 359 177 348 200 C314 201 262 189 232 166Z',
    sideglass: 'M357 193 C375 165 388 138 419 125 Q454 110 492 115 C489 133 477 145 459 154 Q409 179 357 193Z',
    pillar: 'M419 125 L427 122 C432 136 434 148 435 166 L427 170 C427 151 424 136 419 125Z M470 116 L473 116 Q474 129 479 140 L477 143 Q470 133 470 116Z',
    reflection: 'M241 160 C274 132 317 98 353 92 Q412 86 453 99 C413 97 387 106 352 132 C324 152 310 170 297 189 Q259 180 241 160Z',
    dash: 'M243 174 Q291 190 342 194 L348 187 Q296 180 251 167Z',
    firewall: 'M234 166 C270 189 314 199 347 199 C359 176 371 151 398 130 Q445 100 495 105',
    doors: ['M357 199 C356 223 361 242 356 266', 'M432 169 Q440 198 435 224', 'M478 145 Q492 151 489 171 Q481 195 476 206'],
    handles: ['M407 187q10-2 17-9q4-1 3 2q-8 7-18 9Z','M472 158q7-2 13-7q3-1 2 2q-6 6-14 7Z'],
    mirror: 'M355 194 Q366 186 373 182 C383 181 394 184 398 191 Q397 195 383 196 L361 198Z',
    farMirror: 'M243 158 Q240 149 246 143 Q251 139 254 145 L251 152Z',
    lamp: 'M242 251 C257 242 278 231 299 228 C294 240 284 251 271 254 Q255 258 242 251Z',
    lampLed: 'M246 251 Q273 240 296 230 Q290 239 278 244 Q258 251 246 251Z',
    lampFar: 'M166 216 Q171 202 184 193 Q180 207 176 224 Q171 231 166 221Z',
    signal: 'M347 224q6-4 9-6l-3 6-5 4Z',
    tail: 'M519 131l7-5 3 5-7 5Z',
    wheels: [[323,271,21,34,.27], [502,197,17.4,28,.26]],
  },
  modely: {
    body: 'M162 266 C155 255 156 234 163 217 C171 198 210 184 234 168 C254 143 277 119 321 103 C361 88 401 93 445 97 C483 101 510 109 518 131 C525 151 525 173 516 189 C514 175 504 168 493 174 C478 181 472 195 465 216 L345 273 C347 252 340 234 326 236 C308 238 294 257 289 295 Q279 301 260 300 C223 300 182 285 164 273Z',
    side: 'M294 243 C319 223 345 210 358 195 C418 186 482 146 502 128 Q510 121 510 117 C522 126 528 164 516 189 C514 175 504 168 493 174 C478 181 472 195 465 216 L345 273 C347 252 340 234 326 236 Q306 241 294 257Z',
    rocker: 'M346 261 C380 245 428 224 468 206 L465 216 L345 273Z',
    hood: 'M162 218 C176 197 212 183 234 169 C269 187 299 195 339 195 Q359 189 364 186 C344 210 313 213 298 224 C264 250 232 253 218 247 C194 240 172 230 162 218Z',
    fascia: 'M162 217 C165 230 187 242 217 248 Q249 259 277 242 Q298 229 309 219 C299 234 292 256 290 276 L289 295 Q281 302 259 299 C221 299 181 285 164 273 C156 267 154 253 157 239Z',
    bumper: 'M165 256 C183 269 208 274 232 281 L243 290 Q239 294 225 289 C202 283 175 276 164 269 Q160 263 165 256Z',
    vent: 'M244 279 Q260 281 279 277 L277 286 Q272 292 254 292 L241 290 Q263 287 270 283 Q252 284 244 279Z',
    crease: 'M356 230 C395 217 437 194 475 178 Q446 209 355 243Z',
    glass: 'M232 168 C254 139 286 114 322 103 C355 90 389 91 434 97 C454 99 476 101 495 108 Q444 107 411 126 C376 145 357 172 339 197 Q281 193 232 168Z',
    sideglass: 'M352 190 C376 157 390 137 419 124 Q452 113 486 115 C476 135 464 147 445 155 C416 169 377 186 352 190Z',
    pillar: 'M416 125 L424 122 C427 135 430 148 433 161 L426 165 Q423 141 416 125Z M463 116 L465 116 Q467 125 472 134 L470 137 Q465 131 463 116Z',
    reflection: 'M242 162 C267 133 314 105 352 97 Q403 91 448 102 Q399 102 371 124 C342 145 328 166 313 190 Q278 182 242 162Z',
    dash: 'M242 173 Q289 191 333 193 L343 186 Q294 182 250 167Z',
    firewall: 'M233 169 C269 188 303 196 338 197 C359 171 378 146 408 128 Q454 105 494 108',
    doors: ['M353 198 Q350 219 354 262', 'M427 165 Q434 189 425 233', 'M474 142 Q488 152 483 174 Q470 199 465 216'],
    handles: ['M399 185q10-3 16-8q3-1 3 2q-7 6-17 8Z','M462 158q9-4 14-8q3-1 2 2q-5 6-14 8Z'],
    mirror: 'M350 194 Q359 188 368 182 C376 181 386 184 390 190 Q388 194 379 195 L355 199Z',
    farMirror: 'M241 157 Q242 149 247 145 Q251 145 251 150 L246 154Z',
    lamp: 'M242 251 C258 243 277 232 297 226 Q289 245 277 250 Q259 257 242 251Z',
    lampLed: 'M245 250 Q264 243 293 229 Q288 238 276 243 Q257 249 245 250Z',
    lampFar: 'M161 220 Q169 201 183 195 Q176 214 169 227Z',
    signal: 'M346 222q6-4 8-7l-2 6-5 4Z',
    tail: 'M512 135l7-5 4 5-8 5Z',
    wheels: [[322,272,20.8,34,.28], [494,205,17.7,28,.28]],
  },
};

function frunk(c) {
  return p(c.rim, ref('trim'), 'stroke="#383d44" stroke-width=".58"') +
    p(c.rim, '#343940', 'transform="translate(6 7) scale(.978 .969)"') +
    p(c.cowl, '#22272e', 'stroke="#171b20" stroke-width="1"') +
    p(c.hatchBed, '#15191e', 'stroke="#7a8188" stroke-opacity=".65" stroke-width="1.16"') +
    p(c.liner, ref('glassSide')) + p(c.floor, '#30363c', 'stroke="#161b20" stroke-width=".72"') +
    line(c.hatchBed, '#767d82', .65, .61) +
    '<circle cx="293" cy="210" r="1.5" fill="#709bb3" stroke="#1b2127" stroke-width=".5"/>' +
    line(c.strut, '#101419', 2.8) + line(c.strut, '#788087', 1.05, .75) +
    p(c.hood, ref('side'), 'stroke="#26292f" stroke-width="1"') +
    p(c.skin, ref('glassSide'), 'stroke="#1d2228" stroke-width=".9"') +
    p(c.padding, '#1b2025', 'stroke="#7a8084" stroke-opacity=".54" stroke-width=".73"') +
    c.ribs.map(d => p(d, '#b9c0c6', 'opacity=".12" stroke="#13171d" stroke-width=".62"')).join('') +
    line(c.hood, '#f2f6fa', .5, .47);
}

function trunk(c) {
  return p(c.quarter, ref('trim'), 'stroke="#30353c" stroke-width="1"') +
    p(c.underside, ref('glassSide'), 'stroke="#23292e" stroke-width="1.1"') +
    p(c.quarterLiner, '#181e24', 'stroke="#697178" stroke-opacity=".68" stroke-width=".73"') +
    line(c.quarterRib, '#363f47', 1.15, .81) +
    line(c.quarterStrut, '#14191f', 2.4) + line(c.quarterStrut, '#acb1b8', .78, .65);
}

function drawingParts(model, color) {
  const c = cars[model];
  const isY = model === 'modely';
  const shadow = '<ellipse cx="339" cy="248" rx="211" ry="43" fill="' + ref('shadow') + '" transform="rotate(-13 339 248)"/>' +
    '<ellipse cx="303" cy="281" rx="143" ry="34" fill="' + ref('shadow') + '"/>';
  const chassis = p(c.body, ref('body'), 'stroke="#292e34" stroke-width=".58"') +
    p(c.side, ref('side')) + p(c.rocker, ref('sill')) +
    p(c.crease, '#f2f5fa', 'opacity=".14"') + p(c.hood, ref('hood')) +
    p(c.fascia, ref('nose')) +
    line(isY ? 'M165 241 C188 259 245 269 281 253' : 'M164 238 C190 256 246 269 285 252', '#f7fbff', .74, .44) +
    p(c.bumper, '#14191f') + line(c.bumper, '#d4dae0', .63, .49) + p(c.vent, '#333a42') +
    line(isY ? 'M170 274Q230 304 280 293' : 'M167 265Q225 298 280 294', '#eee', .7, .31);
  const glazing = p(c.glass, ref('glass'), 'stroke="#161b20" stroke-width="1"') +
    p(c.reflection, '#f7fbff', 'opacity=".095"') + p(c.dash, '#1b2025', 'opacity=".77"') +
    line(isY ? 'M246 173Q276 187 306 190 M303 191Q319 193 332 193' : 'M247 174 Q280 188 313 192 M301 192Q319 195 340 196', '#0d1116', .78, .82) +
    line(c.glass, '#ced4db', .65, .42) +
    p(c.sideglass, ref('glassSide'), 'stroke="#24292f" stroke-width=".7"') +
    p(c.pillar, '#161b20', 'opacity=".84"') +
    line(c.firewall, '#eef4fc', 1.05, .69) +
    line(c.sideglass, '#e0e9f1', .65, .42);
  const details = c.doors.map(d => line(d,'#252b33',.62,.55)).join('') +
    c.handles.map(d => p(d, ref('trim'), 'stroke="#363b43" stroke-opacity=".55" stroke-width=".42"')).join('') +
    line(isY ? 'M172 222 C180 214 187 200 215 184 M295 225 C316 216 329 209 342 199' :
      'M176 224 C184 207 190 190 221 177 M301 225 C315 217 331 211 346 199', '#fcfcff', .84, .55) +
    p(c.signal, '#323941') + line(c.signal, '#e1e6eb', .55, .54) +
    p(c.tail, '#713039', 'stroke="#171a1f" stroke-width=".55"') + line(c.tail, '#e27677', .53, .58) +
    p(c.lampFar, ref('lens'), 'stroke="#232a35" stroke-width=".85"') +
    p(c.lamp, ref('lens'), 'stroke="#212933" stroke-width="1.03"') +
    p(c.lampLed, '#e1eff8', 'opacity=".82"') +
    line(isY ? 'M249 252Q272 252 288 239' : 'M249 253Q274 253 289 240', '#808d99', .86, .73) +
    line(isY ? 'M165 221Q172 216 179 199' : 'M169 224Q174 217 181 198', '#c4ced7', .8, .74) +
    p(c.mirror, ref('trim'), 'stroke="#343b43" stroke-width=".65"') +
    line(c.mirror, '#e6ecf1', .61, .35) +
    line(isY ? 'M343 220 Q337 225 332 229' : 'M347 220 Q342 224 339 230', '#f5f8fa', .67, .39);
  const art = openings[model];
  return {
    defs: defs(color),
    layers: [
      { svg: shadow + c.wheels.map(w => wheel(...w, isY)).join('') + p(c.farMirror, ref('trim'), 'stroke="#50555b" stroke-width=".6"') },
      { cls: 'o-t', svg: trunk(art) },
      { svg: chassis + glazing },
      { cls: 'o-f', svg: frunk(art) },
      { svg: details },
    ],
  };
}

export { drawingParts };
