// Original scenery for Wuzzleburg (simple shapes, thick outlines).
// Each builder returns SVG markup; the outdoor map is one long street.
"use strict";
const K = '#2b2140', SW = 6;
const rnd = (seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647)(42);

function tree(x, y, s = 1, c = '#6cc24a') {
  return `<g transform="translate(${x} ${y}) scale(${s})" stroke="${K}" stroke-width="${SW}">
    <path d="M-12 0 Q-6 -110 -14 -200 L14 -200 Q6 -110 12 0Z" fill="#a86f45"/>
    <circle cx="0" cy="-240" r="78" fill="${c}"/><circle cx="-48" cy="-205" r="44" fill="${c}"/><circle cx="50" cy="-210" r="48" fill="${c}"/></g>`;
}
function lolli(x, y, s, c) {
  return `<g transform="translate(${x} ${y}) scale(${s})" stroke="${K}" stroke-width="${SW}"><path d="M0 0 Q-8 -80 4 -150" fill="none"/><circle cx="4" cy="-190" r="48" fill="${c}"/></g>`;
}
function flower(x, y, s, c) {
  const petals = [0, 72, 144, 216, 288].map(a => `<ellipse rx="22" ry="38" transform="rotate(${a}) translate(0 -34)" fill="${c}"/>`).join('');
  return `<g stroke="${K}" stroke-width="${SW}"><path d="M${x} ${y} Q${x - 10} ${y - 70 * s} ${x} ${y - 130 * s}" fill="none"/>
    <g transform="translate(${x} ${y - 130 * s}) scale(${s})">${petals}<circle r="20" fill="#ffe46b"/></g></g>`;
}
function sign(x, y, text) {
  const w = Math.max(150, text.length * 15 + 40);
  return `<g stroke="${K}" stroke-width="5"><rect x="${x - 8}" y="${y - 150}" width="16" height="150" fill="#a86f45"/>
    <rect x="${x - w / 2}" y="${y - 190}" width="${w}" height="56" rx="12" fill="#fff6d8"/></g>
    <text x="${x}" y="${y - 153}" text-anchor="middle" font-family="Fredoka,sans-serif" font-weight="600" font-size="26" fill="${K}">${text}</text>`;
}

const LANDMARK = {
  forest(cx, y) {
    let s = '';
    [[-470, 1.25, '#4fae3b'], [-300, 1.05, '#6cc24a'], [-120, 1.35, '#4fae3b'], [80, 1.1, '#5dbb45'], [260, 1.3, '#4fae3b'], [430, 1.0, '#6cc24a']]
      .forEach(([dx, sc, c]) => s += tree(cx + dx, y, sc, c));
    s += `<g stroke="${K}" stroke-width="5">${[[-220, 1], [150, .8], [360, 1.1]].map(([dx, sc]) => `<g transform="translate(${cx + dx} ${y}) scale(${sc})"><rect x="-10" y="-40" width="20" height="40" fill="#fff6d8"/><path d="M-42 -38 Q0 -90 42 -38Z" fill="#ff5a6e"/><circle cx="-14" cy="-56" r="6" fill="#fff" stroke-width="3"/><circle cx="12" cy="-50" r="5" fill="#fff" stroke-width="3"/></g>`).join('')}</g>`;
    return s;
  },
  garden(cx, y) {
    let s = '';
    [[-380, 1.1, '#ff6fb5'], [-250, 1.4, '#ffe46b'], [-110, 1.2, '#b98cff'], [40, 1.5, '#ff9fcf'], [190, 1.15, '#9ad0ff'], [330, 1.35, '#ff6fb5'], [440, 1.0, '#ffe46b']]
      .forEach(([dx, sc, c]) => s += flower(cx + dx, y, sc, c));
    let fence = '';
    for (let i = -480; i <= 480; i += 64) fence += `<path d="M${cx + i} ${y}V${y - 120}l26 -26 26 26V${y}Z" fill="#fff"/>`;
    s += `<g stroke="${K}" stroke-width="5">${fence}<rect x="${cx - 490}" y="${y - 95}" width="980" height="20" fill="#fff"/><rect x="${cx - 490}" y="${y - 45}" width="980" height="20" fill="#fff"/></g>`;
    return s;
  },
  wubbzys_house(cx, y) {
    return `<g stroke="${K}" stroke-width="${SW}">
      <path d="M${cx - 190} ${y} Q${cx - 215} ${y - 200} ${cx - 175} ${y - 330} L${cx + 170} ${y - 345} Q${cx + 215} ${y - 190} ${cx + 195} ${y}Z" fill="#ffd36b"/>
      <path d="M${cx - 230} ${y - 310} Q${cx - 30} ${y - 520} ${cx + 230} ${y - 330} Q${cx + 40} ${y - 360} ${cx - 230} ${y - 310}Z" fill="#ff7a5c"/>
      <path d="M${cx + 90} ${y - 420} v-90 h50 v110" fill="#ff7a5c"/>
      <path d="M${cx + 115} ${y - 530} q-30 -30 0 -55 q30 -25 0 -55" fill="none" stroke-width="5"/>
      <path d="M${cx - 50} ${y} v-120 a50 50 0 0 1 100 0 v120Z" fill="#a86f45"/><circle cx="${cx + 30}" cy="${y - 60}" r="7" fill="${K}"/>
      <circle cx="${cx - 115}" cy="${y - 200}" r="42" fill="#bfe8ff"/><circle cx="${cx + 115}" cy="${y - 210}" r="42" fill="#bfe8ff"/>
      <rect x="${cx + 260}" y="${y - 120}" width="14" height="120" fill="#a86f45"/><rect x="${cx + 235}" y="${y - 160}" width="64" height="44" rx="20" fill="#7ab8ff"/></g>`;
  },
  town_square(cx, y) {
    const shop = (x, w, h, c, aw) => `<g stroke="${K}" stroke-width="${SW}"><rect x="${x}" y="${y - h}" width="${w}" height="${h}" fill="${c}"/>
      <path d="M${x - 15} ${y - h + 70} h${w + 30} l-20 -50 h${-(w - 10)}Z" fill="${aw}"/>
      <rect x="${x + 30}" y="${y - h + 100}" width="${w * .4}" height="90" fill="#bfe8ff"/><rect x="${x + w * .6}" y="${y - 140}" width="${w * .28}" height="140" fill="#a86f45"/></g>`;
    let s = shop(cx - 560, 260, 300, '#ffb6dd', '#ff6fb5') + shop(cx + 320, 240, 280, '#aef5dc', '#4fc6a0');
    s += `<g stroke="${K}" stroke-width="${SW}"><rect x="${cx - 270}" y="${y - 360}" width="200" height="360" fill="#e7dcff"/><path d="M${cx - 290} ${y - 360} L${cx - 170} ${y - 440} L${cx - 50} ${y - 360}Z" fill="#b98cff"/>
      ${[0, 1, 2].map(i => `<rect x="${cx - 250 + i * 60}" y="${y - 300}" width="24" height="300" fill="#fff"/>`).join('')}</g>
      <text x="${cx - 170}" y="${y - 375}" text-anchor="middle" font-family="Fredoka,sans-serif" font-weight="700" font-size="24" fill="${K}">LIBRARY</text>`;
    s += `<g stroke="${K}" stroke-width="${SW}"><ellipse cx="${cx + 120}" cy="${y - 20}" rx="150" ry="36" fill="#9ad0ff"/><rect x="${cx + 100}" y="${y - 150}" width="40" height="130" fill="#e7dcff"/>
      <ellipse cx="${cx + 120}" cy="${y - 150}" rx="70" ry="18" fill="#9ad0ff"/></g>
      <g fill="none" stroke="#7ab8ff" stroke-width="8"><path d="M${cx + 110} ${y - 165} q-60 -70 -110 60"/><path d="M${cx + 130} ${y - 165} q60 -70 110 60"/></g>`;
    [-640, 620].forEach(dx => s += `<g stroke="${K}" stroke-width="${SW}"><rect x="${cx + dx - 6}" y="${y - 260}" width="12" height="260" fill="#6b5b8a"/><circle cx="${cx + dx}" cy="${y - 270}" r="22" fill="#ffe46b"/></g>`);
    return s;
  },
  wubb_club(cx, y) {
    return `<g stroke="${K}" stroke-width="${SW}">
      <path d="M${cx - 200} ${y} V${y - 380} Q${cx} ${y - 470} ${cx + 200} ${y - 380} V${y}Z" fill="#c39be0"/>
      <path d="M${cx - 200} ${y - 260} Q${cx} ${y - 300} ${cx + 200} ${y - 260} M${cx - 200} ${y - 140} Q${cx} ${y - 180} ${cx + 200} ${y - 140}" fill="none" stroke="#fff" stroke-width="16"/>
      <path d="M${cx - 200} ${y - 260} Q${cx} ${y - 300} ${cx + 200} ${y - 260} M${cx - 200} ${y - 140} Q${cx} ${y - 180} ${cx + 200} ${y - 140}" fill="none"/>
      <path d="M${cx - 70} ${y} v-110 a70 70 0 0 1 140 0 v110Z" fill="#ffe46b"/>
      <circle cx="${cx}" cy="${y - 330}" r="44" fill="#bfe8ff"/>
      <path d="M${cx + 200} ${y - 330} q160 30 120 130 q-40 80 60 120 q60 30 80 80" fill="none" stroke="${K}" stroke-width="44"/>
      <path d="M${cx + 200} ${y - 330} q160 30 120 130 q-40 80 60 120 q60 30 80 80" fill="none" stroke="#ff9fcf" stroke-width="30"/>
      <path d="M${cx} ${y - 440} v-110" fill="none"/><path d="M${cx} ${y - 550} l90 25 -90 25Z" fill="#ff6fb5"/>
      <rect x="${cx - 120}" y="${y - 235}" width="240" height="56" rx="14" fill="#fff6d8"/></g>
      <text x="${cx}" y="${y - 196}" text-anchor="middle" font-family="Fredoka,sans-serif" font-weight="700" font-size="32" fill="${K}">WUBB CLUB</text>`;
  },
  workshop(cx, y) {
    const gear = (x, yy, r, c) => `<g transform="translate(${x} ${yy})" stroke="${K}" stroke-width="${SW}" fill="${c}">${Array.from({ length: 8 }, (_, i) => `<rect x="-14" y="${-r - 18}" width="28" height="30" transform="rotate(${i * 45})"/>`).join('')}<circle r="${r}"/><circle r="${r * .35}" fill="#fff6d8"/></g>`;
    return `<g stroke="${K}" stroke-width="${SW}">
      <rect x="${cx - 260}" y="${y - 300}" width="520" height="300" fill="#ffb6dd"/>
      <path d="M${cx - 290} ${y - 300} h580 l-40 -60 h-500Z" fill="#7ad6c0"/>
      <rect x="${cx - 190}" y="${y - 220}" width="250" height="220" fill="#d7dde6"/>
      ${[0, 1, 2, 3, 4].map(i => `<path d="M${cx - 190} ${y - 180 + i * 40} h250" fill="none" stroke-width="4"/>`).join('')}
      <rect x="${cx + 110}" y="${y - 230}" width="110" height="90" fill="#bfe8ff"/></g>
      ${gear(cx, y - 400, 52, '#bfc9d6')}${gear(cx + 92, y - 360, 30, '#ffe46b')}
      <g stroke="${K}" stroke-width="${SW}"><circle cx="${cx - 340}" cy="${y - 34}" r="34" fill="#555"/><circle cx="${cx - 340}" cy="${y - 34}" r="12" fill="#ddd"/>
      <rect x="${cx + 290}" y="${y - 80}" width="90" height="80" fill="#c98b5a"/><rect x="${cx + 310}" y="${y - 150}" width="60" height="70" fill="#d9a06a"/>
      <path d="M${cx + 450} ${y} v-200 q30 -80 60 0 v200Z" fill="#fff"/><path d="M${cx + 450} ${y} l-30 20 30 -70Z M${cx + 510} ${y} l30 20 -30 -70Z" fill="#ff5a6e"/><circle cx="${cx + 480}" cy="${y - 150}" r="16" fill="#bfe8ff"/></g>`;
  },
  waldens_house(cx, y) {
    return `<g stroke="${K}" stroke-width="${SW}">
      <rect x="${cx - 230}" y="${y - 320}" width="460" height="320" fill="#d6c2f0"/>
      <path d="M${cx - 270} ${y - 320} L${cx} ${y - 500} L${cx + 270} ${y - 320}Z" fill="#7a5cff"/>
      <g transform="translate(${cx + 110} ${y - 450}) rotate(-30)"><rect x="-10" y="-22" width="130" height="44" rx="10" fill="#bfc9d6"/><rect x="110" y="-30" width="30" height="60" rx="6" fill="#9ad0ff"/></g>
      <path d="M${cx + 90} ${y - 410} l-20 60 M${cx + 90} ${y - 410} l20 60" fill="none"/>
      <rect x="${cx - 50}" y="${y - 150}" width="100" height="150" fill="#a86f45"/>
      <rect x="${cx - 190}" y="${y - 250}" width="110" height="110" fill="#bfe8ff"/><rect x="${cx + 80}" y="${y - 250}" width="110" height="110" fill="#bfe8ff"/>
      ${[0, 1, 2].map(i => `<rect x="${cx - 180 + i * 30}" y="${y - 190}" width="22" height="48" fill="${['#ff9fcf', '#ffe46b', '#8fd35a'][i]}" stroke-width="3"/>`).join('')}
      <ellipse cx="${cx - 300}" cy="${y - 40}" rx="70" ry="50" fill="#5dbb45"/><ellipse cx="${cx + 300}" cy="${y - 40}" rx="70" ry="50" fill="#5dbb45"/></g>`;
  },
  pond(cx, y) {
    return `<g stroke="${K}" stroke-width="${SW}">
      <ellipse cx="${cx}" cy="${y - 20}" rx="420" ry="70" fill="#7ab8ff"/>
      <path d="M${cx - 330} ${y - 25} q60 -18 120 0 M${cx + 60} ${y - 10} q60 -18 120 0" fill="none" stroke="#fff" stroke-width="5"/>
      ${[[-220, -30], [-60, -5], [140, -40], [260, -12]].map(([dx, dy]) => `<path d="M${cx + dx} ${y + dy} m-36 0 a36 16 0 1 0 72 0 l-36 0Z" fill="#5dbb45"/>`).join('')}
      <circle cx="${cx + 140}" cy="${y - 52}" r="12" fill="#ff9fcf"/>
      <rect x="${cx + 300}" y="${y - 60}" width="200" height="22" fill="#c98b5a"/><rect x="${cx + 320}" y="${y - 40}" width="14" height="50" fill="#a86f45"/><rect x="${cx + 470}" y="${y - 40}" width="14" height="50" fill="#a86f45"/>
      ${[-470, -440, -500].map((dx, i) => `<path d="M${cx + dx} ${y} v-${120 + i * 20}" fill="none"/><rect x="${cx + dx - 9}" y="${y - 150 - i * 20}" width="18" height="50" rx="9" fill="#a86f45"/>`).join('')}
      <g transform="translate(${cx - 60} ${y - 20})"><ellipse rx="34" ry="22" fill="#8fd35a"/><circle cx="-14" cy="-22" r="11" fill="#fff"/><circle cx="14" cy="-22" r="11" fill="#fff"/><circle cx="-14" cy="-22" r="4" fill="${K}"/><circle cx="14" cy="-22" r="4" fill="${K}"/></g></g>`;
  },
};

function outdoorLayers(world) {
  const W = world.outdoor_width, Y = 770;
  // far layer (parallax .35)
  const fw = W * .35 + 2400;
  let far = `<svg width="${fw}" height="900" viewBox="-1200 0 ${fw} 900" xmlns="http://www.w3.org/2000/svg">`;
  let d = `M-1200 640`;
  for (let x = -1200; x < fw; x += 400) d += ` Q${x + 200} ${520 + rnd() * 60} ${x + 400} ${630 + rnd() * 30}`;
  far += `<path d="${d} V900 H-1200Z" fill="#c5ecd0" stroke="${K}" stroke-width="5"/>`;
  for (let x = -1100; x < fw; x += 520 + rnd() * 300) {
    const y = 120 + rnd() * 160, s = .7 + rnd() * .6;
    far += `<path transform="translate(${x} ${y}) scale(${s})" d="M0 40c-10-45 50-70 80-40 20-45 95-35 100 15 45-5 60 55 20 70H10c-45 0-55-40-10-45z" fill="#fff" stroke="${K}" stroke-width="5"/>`;
  }
  far += `</svg>`;
  // mid layer (parallax .65)
  const mw = W * .65 + 2400;
  let mid = `<svg width="${mw}" height="900" viewBox="-1200 0 ${mw} 900" xmlns="http://www.w3.org/2000/svg">`;
  d = `M-1200 700`;
  for (let x = -1200; x < mw; x += 600) d += ` Q${x + 300} ${600 + rnd() * 50} ${x + 600} ${690 + rnd() * 20}`;
  mid += `<path d="${d} V900 H-1200Z" fill="#a8e06a" stroke="${K}" stroke-width="5"/>`;
  const cols = ['#ff9fcf', '#ffd36b', '#b98cff', '#7ad6c0'];
  for (let x = -1100; x < mw; x += 260 + rnd() * 260) mid += lolli(x, 690, .7 + rnd() * .4, cols[Math.floor(rnd() * 4)]);
  mid += `</svg>`;
  // ground + landmarks (parallax 1)
  let g = `<svg width="${W}" height="900" viewBox="0 0 ${W} 900" xmlns="http://www.w3.org/2000/svg">`;
  d = `M0 740`;
  for (let x = 0; x < W; x += 500) d += ` Q${x + 250} ${720 + rnd() * 20} ${x + 500} 740`;
  g += `<path d="${d} V900 H0Z" fill="#8fd35a" stroke="${K}" stroke-width="${SW}"/>`;
  for (const p of world.places) if (p.kind === 'outdoor' && LANDMARK[p.id]) g += LANDMARK[p.id](p.x, Y);
  for (const p of world.places) if (p.kind === 'outdoor') g += sign(p.x - 470, 800, p.name);
  g += `<path d="M0 800 Q${W / 4} 790 ${W / 2} 800 T${W} 800 V900 H0Z" fill="#ffe7a3" stroke="${K}" stroke-width="${SW}"/>`;
  for (let x = 120; x < W; x += 260 + rnd() * 200) g += `<ellipse cx="${x}" cy="${840 + rnd() * 40}" rx="${16 + rnd() * 20}" ry="5" fill="${K}" opacity=".1"/>`;
  g += `</svg>`;
  return { width: W, sky: '#bfe8ff', layers: [{ f: .35, x0: -1200, svg: far }, { f: .65, x0: -1200, svg: mid }, { f: 1, x0: 0, svg: g }] };
}

function room(W, wall, floor, inner) {
  return `<svg width="${W}" height="900" viewBox="0 0 ${W} 900" xmlns="http://www.w3.org/2000/svg">
    <rect width="${W}" height="900" fill="${wall}"/>${inner}
    <rect x="0" y="760" width="${W}" height="140" fill="${floor}" stroke="${K}" stroke-width="${SW}"/>
    <g stroke="${K}" stroke-width="${SW}"><rect x="90" y="420" width="190" height="340" fill="#a86f45"/><circle cx="250" cy="600" r="9" fill="${K}"/></g></svg>`;
}

function indoorLayers(id) {
  const W = 2000;
  let inner = '';
  if (id === 'workshop_inside') {
    inner += `<g fill="none" stroke="#e8b97f" stroke-width="4">${Array.from({ length: 9 }, (_, i) => `<path d="M0 ${80 + i * 80}H${W}"/>`).join('')}</g>
      <rect x="420" y="140" width="560" height="320" rx="16" fill="#c98b5a" stroke="${K}" stroke-width="${SW}"/>
      <g fill="#7b4d2c">${Array.from({ length: 28 }, (_, i) => `<circle cx="${460 + (i % 7) * 80}" cy="${180 + Math.floor(i / 7) * 80}" r="7"/>`).join('')}</g>
      <g stroke="${K}" stroke-width="${SW}"><rect x="480" y="210" width="30" height="120" rx="8" fill="#9ad0ff"/><rect x="600" y="190" width="24" height="150" rx="8" fill="#ff9fcf"/><circle cx="770" cy="250" r="45" fill="#ffe46b"/><rect x="860" y="200" width="70" height="40" rx="10" fill="#b98cff"/>
      <rect x="1150" y="560" width="620" height="40" rx="8" fill="#c98b5a"/><rect x="1180" y="600" width="30" height="160" fill="#c98b5a"/><rect x="1710" y="600" width="30" height="160" fill="#c98b5a"/>
      <rect x="1300" y="470" width="140" height="90" rx="12" fill="#bfc9d6"/><circle cx="1340" cy="515" r="16" fill="#ff5a6e"/><circle cx="1400" cy="515" r="16" fill="#8fd35a"/></g>`;
    return { width: W, sky: '#ffd9a8', layers: [{ f: 1, x0: 0, svg: room(W, '#ffd9a8', '#9b6a43', inner) }] };
  }
  if (id === 'waldens_study') {
    const shelf = x => `<rect x="${x}" y="130" width="420" height="630" rx="10" fill="#a27450" stroke="${K}" stroke-width="${SW}"/>` +
      [0, 1, 2, 3].map(r => `<rect x="${x + 18}" y="${150 + r * 150}" width="384" height="130" fill="#6e4a30" stroke="${K}" stroke-width="5"/>` +
        Array.from({ length: 10 }, (_, i) => `<rect x="${x + 26 + i * 37}" y="${170 + r * 150 + (i % 3) * 8}" width="30" height="${110 - (i % 3) * 8}" fill="${['#ff9fcf', '#9ad0ff', '#ffe46b', '#b98cff', '#8fd35a'][(i + r) % 5]}" stroke="${K}" stroke-width="3"/>`).join('')).join('');
    inner += shelf(420) + shelf(1460) + `<g stroke="${K}" stroke-width="${SW}"><rect x="960" y="170" width="360" height="260" rx="20" fill="#bfe8ff"/><path d="M1140 170v260M960 300h360" fill="none"/>
      <circle cx="1060" cy="610" r="70" fill="#7ab8ff"/><path d="M1010 570 q50 30 100 -10 M1000 640 q60 -20 120 10" fill="none" stroke-width="5"/><path d="M1060 680v80M1020 760h80" fill="none"/></g>`;
    return { width: W, sky: '#e7dcff', layers: [{ f: 1, x0: 0, svg: room(W, '#e7dcff', '#b893d9', inner) }] };
  }
  // clubhouse
  inner += `<g>${Array.from({ length: 13 }, (_, i) => `<rect x="${i * 160}" y="0" width="80" height="760" fill="#f3e6ff"/>`).join('')}</g>
    <g stroke="${K}" stroke-width="${SW}"><circle cx="700" cy="230" r="80" fill="#bfe8ff"/><circle cx="1300" cy="230" r="80" fill="#bfe8ff"/>
    <path d="M1500 760 V380 h90 V760" fill="#c39be0"/><path d="M1590 400 q220 40 160 180 q-50 100 120 180" fill="none" stroke="${K}" stroke-width="54"/><path d="M1590 400 q220 40 160 180 q-50 100 120 180" fill="none" stroke="#ff9fcf" stroke-width="38"/>
    <ellipse cx="560" cy="700" rx="150" ry="34" fill="#7ad6c0"/><path d="M430 700 v60 M690 700 v60" fill="none"/>
    <ellipse cx="960" cy="710" rx="130" ry="30" fill="#ffe46b"/><path d="M850 710 v50 M1070 710 v50" fill="none"/>
    <rect x="1100" y="420" width="220" height="300" rx="14" fill="#ffb6dd"/><circle cx="1150" cy="460" r="30" fill="#ff6fb5"/><rect x="1200" y="560" width="80" height="80" fill="#9ad0ff"/></g>`;
  return { width: W, sky: '#f3e6ff', layers: [{ f: 1, x0: 0, svg: room(W, '#e9d7ff', '#ffcf5c', inner) }] };
}
