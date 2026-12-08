const models = {
  model3: {
    x: 148,
    shape: 'M0 77 C-26 77-55 86-75 103 C-91 117-88 151-85 177 L-82 221 C-87 278-86 341-84 380 L-87 425 C-92 467-86 485-74 497 C-61 514-31 523 0 523 C31 523 61 514 74 497 C86 485 92 467 87 425 L84 380 C86 341 87 278 82 221 L85 177 C88 151 91 117 75 103 C55 86 26 77 0 77Z',
    hood: 'M0 83 C-15 83-31 86-44 91 C-52 103-64 132-69 161 L-70 190 Q0 148 70 190 L69 161 C64 132 52 103 44 91 C31 86 15 83 0 83Z',
    glass: 'M-70 189 Q0 148 70 189 L65 317 C64 365 61 431 49 472 C43 488 20 494 0 494 C-20 494-43 488-49 472 C-61 431-64 365-65 317Z',
    seal: 'M-64 230 Q0 226 64 230',
    rearSeal: '',
    headlight: 'M-46 93 Q-65 99-74 113 Q-80 124-76 132 Q-71 134-64 120 Q-56 105-46 93Z',
    rearLight: 'M-83 481 Q-80 491-72 499 L-70 497 Q-76 491-82 479Z',
    sill: 'M-78 199 Q-80 291-77 362 Q-78 422-70 480 Q-66 485-64 487',
    door: 'M-81 271 L-70 279 M-81 331 L-65 340 M-82 398 L-60 401',
    handle: 'M-75 300l1 12m0 51 1 11',
    belt: 'M-79 229 Q-91 225-102 240 L-102 244 Q-93 242-82 239Z',
    frunk: 'M0 87 Q-24 86-43 95 Q-63 116-67 160 Q-35 149 0 149 Q35 149 67 160 Q63 116 43 95 Q24 86 0 87Z',
    frontWell: 'M0 96 C-24 96-37 100-42 110 Q-53 123-55 148 Q0 135 55 148 Q53 123 42 110 C37 100 24 96 0 96Z',
    raisedHood: 'M-70 190 Q-68 153-54 128 Q-50 120-41 119 Q0 115 41 119 Q50 120 54 128 Q68 153 70 190 Q0 176-70 190Z',
    raisedCrease: 'M-54 132 Q0 120 54 132',
    rearOpening: 'M-67 478 Q-58 481-46 485 C-30 494 30 494 46 485 Q58 481 67 478 Q67 498 45 510 Q0 526-45 510 Q-67 498-67 478Z',
    rearFloor: 'M-53 490 Q0 508 53 490 Q50 504 33 508 Q0 519-33 508 Q-50 504-53 490Z',
    raisedTrunk: 'M-58 481 Q-44 476 0 475 Q44 476 58 481 L53 493 Q29 502 0 501 Q-29 502-53 493Z',
    hatchGlass: '',
  },
  modely: {
    x: 138,
    shape: 'M0 67 C-30 67-56 76-78 93 Q-91 105-90 152 Q-85 189-82 216 C-86 277-84 337-87 378 Q-89 419-86 451 C-84 486-73 498-59 506 C-45 514-23 518 0 518 C23 518 45 514 59 506 C73 498 84 486 86 451 Q89 419 87 378 C84 337 86 277 82 216 Q85 189 90 152 Q91 105 78 93 C56 76 30 67 0 67Z',
    hood: 'M0 73 C-17 73-36 76-51 83 C-61 100-67 128-70 179 Q0 142 70 179 C67 128 61 100 51 83 C36 76 17 73 0 73Z',
    glass: 'M-70 178 Q0 144 70 178 Q61 282 60 372 C59 415 55 459 49 481 C46 497 25 504 0 504 C-25 504-46 497-49 481 C-55 459-59 415-60 372 Q-61 282-70 178Z',
    seal: 'M-62 264 Q0 251 62 264',
    rearSeal: 'M-55 422 Q0 432 55 422',
    headlight: 'M-53 86 Q-74 94-79 109 Q-84 123-77 121 Q-72 110-65 100Z',
    rearLight: 'M-81 473 Q-79 488-68 499 L-66 497 Q-76 486-80 473Z',
    sill: 'M-80 195 Q-77 283-78 369 Q-81 433-67 491',
    door: 'M-81 257 L-66 265 M-83 314 L-63 322 M-85 368 L-61 377',
    handle: 'M-76 282l1 12m0 48 0 11',
    belt: 'M-79 209 Q-95 204-103 224 L-103 229 Q-94 227-82 222Z',
    frunk: 'M0 78 Q-25 77-50 88 C-60 105-64 130-66 150 Q0 132 66 150 C64 130 60 105 50 88 Q25 77 0 78Z',
    frontWell: 'M0 88 Q-32 89-43 103 Q-53 118-54 137 Q0 123 54 137 Q53 118 43 103 Q32 89 0 88Z',
    raisedHood: 'M-69 179 Q-65 143-49 113 Q-43 105-31 106 Q0 101 31 106 Q43 105 49 113 Q65 143 69 179 Q0 168-69 179Z',
    raisedCrease: 'M-52 124 Q0 109 52 124',
    rearOpening: 'M-57 410 Q0 411 57 410 Q62 444 61 468 C59 496 40 507 0 510 C-40 507-59 496-61 468 Q-62 444-57 410Z',
    rearFloor: 'M-46 429 Q0 431 46 429 Q49 448 48 476 C44 495 20 499 0 499 C-20 499-44 495-48 476 Q-49 448-46 429Z',
    raisedTrunk: 'M-58 408 Q0 398 58 408 Q61 421 57 441 C51 455 30 458 0 459 C-30 458-51 455-57 441 Q-61 421-58 408Z',
    hatchGlass: 'M-51 412 Q0 404 51 412 L49 438 Q35 450 0 451 Q-35 450-49 438Z',
  },
};
const path = (d, fill, rest = '') => '<path d="' + d + '" fill="' + fill + '" ' + rest + '/>';
const stroke = (d, color, width, opacity = 1) => path(d, 'none', 'stroke="' + color + '" stroke-width="' + width + '" opacity="' + opacity + '" stroke-linecap="round" stroke-linejoin="round"');
const mirror = (art) => art + '<g transform="scale(-1 1)">' + art + '</g>';
function topDefs(color) {
  const b = 'var(--paint, ' + color + ')';
  const base = (mix, pct) => 'color-mix(in srgb,' + b + ',' + mix + ' ' + pct + '%)';
  const grad = (id, stops, direction = 'x2="100%" y2="0%"') =>
    '<linearGradient id="' + id + '" x1="0%" y1="0%" ' + direction + '>' +
    stops.map(([at, fill]) => '<stop offset="' + at + '" stop-color="' + fill + '"/>').join('') + '</linearGradient>';
  return '<defs>' +
    grad('shell', [[0, base('#10151b', 66)], [.13, base('white', 24)], [.26, b], [.46, base('white', 46)], [.65, base('white', 16)], [.87, base('#080a0e', 29)], [1, base('#11151b', 68)]]) +
    grad('panel', [[0, base('#161b22', 15)], [.22, base('white', 13)], [.52, base('white', 40)], [.77, b], [1, base('#161b22', 36)]]) +
    grad('raised', [[0, base('white', 48)], [.25, base('white', 23)], [.65, b], [1, base('#181b24', 36)]], 'x2="15%" y2="100%"') +
    grad('tinted', [[0, '#545e68'], [.33, '#232a31'], [.69, '#14191f'], [1, '#303943']]) +
    grad('well', [[0, '#3f4750'], [.21, '#161b21'], [.68, '#252b32'], [1, '#101419']], 'x2="80%" y2="100%"') +
    grad('lens', [[0, '#dbe6ef'], [.32, '#6d7a84'], [.6, '#46515b'], [1, '#20262c']], 'x2="80%" y2="100%"') +
    grad('seat', [[0, '#2b323a'], [.56, '#434c54'], [1, '#272d35']], 'x2="45%" y2="100%"') +
    '<radialGradient id="ambient"><stop stop-color="#000" stop-opacity=".85"/><stop offset=".7" stop-color="#000" stop-opacity=".51"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>' +
    '</defs>';
}
function interior(m) {
  const seat = '<g transform="translate(-32 0)">' +
    path('M-16 229 Q-9 225 9 225 Q18 226 19 244 L18 267 Q18 274 13 277 L-15 277 Q-21 273-20 260 L-20 244Z', 'url(#seat)', 'stroke="#13181d" stroke-width="1.5"') +
    path('M-12 234 Q0 229 12 233 L13 255 Q9 265 13 270 L-13 270 Q-10 264-13 255Z', '#3b454e') +
    stroke('M-14 239Q-11 252-14 261 M14 239Q11 254 14 261', '#72808a', .8, .65) +
    '<rect x="-10" y="221" width="20" height="14" rx="4" fill="#424c55" stroke="#181d22"/>' +
    '</g>';
  return '<clipPath id="cabin"><path d="' + m.glass + '"/></clipPath><g clip-path="url(#cabin)">' +
    path('M-68 188 Q0 163 68 188 L59 374 L53 471 Q0 496-53 471 L-59 374Z', '#11161b') +
    path('M-68 216 Q-9 222 68 216 L67 232 L-66 232Z', '#45424a') +
    '<rect x="-12" y="224" width="25" height="12" rx="1.5" fill="#65737c"/><rect x="-9" y="226" width="19" height="7" rx="1" fill="#889fae"/>' +
    '<circle cx="-34" cy="232" r="13" fill="none" stroke="#111519" stroke-width="4"/>' +
    '<path d="M-46 232h24m-12 0v9" stroke="#454e56" stroke-width="2"/>' +
    '<rect x="-7" y="247" width="14" height="83" rx="4" fill="#3c444b"/><circle cy="263" r="4" fill="#171c22"/><circle cy="274" r="4" fill="#171c22"/>' +
    mirror(seat) +
    '<path d="M-52 339Q-43 320-32 320h64q11 0 20 19l-4 42q-3 9-14 9h-68q-11 0-14-9Z" fill="url(#seat)" stroke="#151b21" stroke-width="2"/>' +
    stroke('M-17 326v53 M17 326v53 M-49 351Q0 360 49 351', '#222a32', 2) +
    '<path d="M-18 352l-2 4m40-4 2 4" stroke="#984a52" stroke-width="2"/>' +
    path(m.glass, 'url(#tinted)', 'opacity=".68"') +
    path('M-80 184 Q-44 169 19 159 Q-2 285-37 481 L-67 471Z', '#c4d2e0', 'opacity=".10"') +
    '</g>';
}
export function topParts(model, color) {
  const m = models[model];
  const yHatch = model === 'modely';
  const decal = mirror(path(m.belt, 'url(#raised)', 'stroke="#29313a" stroke-width="1"') +
    path(m.headlight, 'url(#lens)', 'stroke="#272e34" stroke-width=".92"') +
    stroke(m.headlight, '#d1dce4', .75, .51) +
    path(m.rearLight, '#902d37') + stroke(m.rearLight, '#db6a6d', .88, .61) +
    stroke(m.sill, '#e1e9ee', .95, .63) +
    stroke(m.door, '#20252a', .6, .48) +
    stroke(m.handle, '#2f3840', 2.45, .68) + stroke(m.handle, '#dbe5ed', .8, .65));
  const openFront = path(m.frunk, '#20252b', 'stroke="#afb7be" stroke-width="1"') +
    path(m.frontWell, 'url(#well)', 'stroke="#53616b" stroke-width="1.2"') +
    stroke(yHatch ? 'M-33 103Q0 91 33 103' : 'M-33 117Q0 104 33 117', '#727c84', 1, .61) +
    path(m.raisedHood, 'url(#raised)', 'stroke="#727980" stroke-width=".8"') +
    stroke(m.raisedCrease, '#f7fbff', 1.05, .56);
  const closedFront = path(m.hood, 'url(#panel)', 'stroke="#515b64" stroke-width=".48"') +
    stroke(m.hood, '#f1f5f8', .75, .54);
  const openRear = path(m.rearOpening, '#13191f', 'stroke="#a6adb5" stroke-width="1.1"') +
    path(m.rearFloor, 'url(#well)', 'stroke="#4a535d" stroke-width="1"') +
    path(m.raisedTrunk, 'url(#raised)', 'stroke="#808990" stroke-width="1"') +
    (yHatch ? path(m.hatchGlass, 'url(#tinted)', 'stroke="#20252c" stroke-width="1.4"') : '');
  const closedRear = stroke(yHatch ? 'M-71 488 Q-51 511 0 513 Q51 511 71 488' : 'M-68 486 Q-51 512 0 516 Q51 512 68 486', '#333b45', .68, .47);
  return {
    defs: topDefs(color),
    transform: 'translate(' + m.x + ' 0)',
    layers: [
      { svg: '<ellipse cy="301" rx="116" ry="240" fill="url(#ambient)"/>' +
        path(m.shape, 'url(#shell)', 'stroke="#656e77" stroke-width=".85"') +
        path(m.glass, '#15191f', 'stroke="#12171c" stroke-width="1.8"') +
        interior(m) + stroke(m.glass, '#dce4e9', .75, .75) +
        stroke(m.seal, '#a3aeb7', .7, .42) + (m.rearSeal ? stroke(m.rearSeal, '#acb5bd', .65, .31) : '') + decal },
      { cls: 'c-f', svg: closedFront },
      { cls: 'o-f', svg: openFront },
      { cls: 'c-t', svg: closedRear },
      { cls: 'o-t', svg: openRear },
    ],
  };
}
