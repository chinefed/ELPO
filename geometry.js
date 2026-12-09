import { projectionPalette } from './projection-palette.js';
import { measure } from './operation-math.js';
const radians = Math.PI / 180;
const plotSize = 320;
const center = plotSize / 2;

function format(value, digits = 3) {
  if (!Number.isFinite(value)) return 'undefined';
  const string = Math.abs(value) > 0 && Math.abs(value) < 0.001
    ? value.toExponential(2)
    : (Math.abs(value) < 1e-12 ? 0 : value).toFixed(digits);
  return string.replace('-', '−');
}

function measuresMarkup(kind, first, second) {
  const {x, y, angle, score} = measure(kind, first, second);
  const participation = x * y;
  const angular = angle === null ? null : kind === 'line' ? Math.cos(angle) : Math.sin(angle);
  return `<div class="geo-factor-readout">
    <div><span>Joint participation</span><strong>${format(participation)}</strong><small>${format(x)} × ${format(y)}</small></div>
    <b class="geo-factor-symbol" aria-hidden="true">×</b>
    <div><span>Angular interaction</span><strong>${angular === null ? '—' : format(angular)}</strong><small>${kind === 'line' ? 'cos' : 'sin'}(${angle === null ? 'undefined' : `${format(angle / radians, 0)}°`})</small></div>
    <b class="geo-factor-symbol" aria-hidden="true">=</b>
    <div class="geo-score"><span>Response</span><strong>${format(score)}</strong><small>${kind === 'line' ? 'Dot product' : 'Signed area'}</small></div>
  </div>`;
}

function point(x, y, scale) {
  return [center + x * scale, center - y * scale];
}

function hue(x, y) {
  return (Math.atan2(y, x) / radians + 360) % 360;
}

function plotMarkup({kind, first, second, coordinates, id, selected, hovered}) {
  const line = kind === 'line';
  const sum = first.map((component, index) => component + second[index]);
  const vectors = line ? [first, second] : [first, second, sum];
  const bound = Math.max(...[...vectors, ...coordinates].map(p => Math.hypot(...p)), 0.001);
  const scale = 116 / bound;
  const [ax, ay] = point(first[0], first[1] || 0, scale);
  const [bx, by] = point(second[0], second[1] || 0, scale);
  const [sx, sy] = point(sum[0], sum[1] || 0, scale);
  const {angle} = measure(kind, first, second);
  const r = 32;
  const theta = Math.atan2(first[1] || 0, first[0]);
  const arc = !line && angle && `<path class="geo-angle" d="M${center + r * Math.cos(theta)},${center - r * Math.sin(theta)}
    A${r},${r} 0 0 ${angle > 0 ? 0 : 1} ${center + r * Math.cos(theta + angle)},${center - r * Math.sin(theta + angle)}"/>
    <text x="${center + (r+10) * Math.cos(theta + angle/2)}" y="${center - (r+10) * Math.sin(theta + angle/2)}" class="geo-alpha">α</text>`;
  const rainbow = line ? '' : Array.from({length: 24}, (_, index) => {
    const start = index * 15 * radians;
    const end = (index + 1) * 15 * radians;
    return `<path d="M160,160 L${160 + 123 * Math.cos(start)},${160 - 123 * Math.sin(start)}
      A123,123 0 0 0 ${160 + 123 * Math.cos(end)},${160 - 123 * Math.sin(end)} Z"
      fill="hsl(${index * 15}, 75%, 56%)" opacity=".12"/>`;
  }).join('');
  const dots = coordinates.map((projection, index) => {
    const [x, y] = point(projection[0], projection[1] || 0, scale);
    const role = selected.indexOf(index);
    return `<circle class="geo-dot${role >= 0 ? ' geo-dot-' + role : ''}${index === hovered ? ' geo-dot-focus' : ''}"
      data-plot-patch="${index}" cx="${x}" cy="${y}" r="${index === hovered ? 5 : role >= 0 ? 4 : 2.4}"/>`;
  }).join('');
  const vector = (x, y, role, projection) => {
    const height = line ? role === 'a' ? center - 11 : center + 11 : y;
    const labelX = x + (x < center ? -12 : 12);
    const labelY = height + (line ? (role === 'a' ? -7 : 12) : y < center ? -5 : 12);
    return `<line class="geo-vector geo-vector-${role}" x1="${center}" y1="${line ? height : center}" x2="${x}" y2="${height}"
      marker-end="${Math.hypot(...projection) ? 'url(#' + id + '-' + role + ')' : 'none'}"/>
      <text x="${labelX}" y="${labelY}" class="geo-vector-label geo-vector-${role}">${role === 'a' ? 'x′' : 'y′'}</text>`;
  };

  return `<svg viewBox="0 0 ${plotSize} ${plotSize}" role="img" aria-label="${line ? 'Two vectors projected onto a line' : 'Two projected vectors with their oriented angle and signed area'}">
    <defs>
      <marker id="${id}-a" markerWidth="7" markerHeight="7" refX="5.6" refY="3" orient="auto" markerUnits="userSpaceOnUse"><path class="geo-arrow-a" d="M0 0 6 3 0 6Z"/></marker>
      <marker id="${id}-b" markerWidth="7" markerHeight="7" refX="5.6" refY="3" orient="auto" markerUnits="userSpaceOnUse"><path class="geo-arrow-b" d="M0 0 6 3 0 6Z"/></marker>
    </defs>
    <g>
      ${rainbow}
      ${line ? `<path class="geo-line-minus" d="M29,160 H160"/><path class="geo-line-plus" d="M160,160 H291"/>
        <text class="geo-axis-label" x="30" y="188">−</text><text class="geo-axis-label" x="282" y="188">+</text>`
        : `<path class="geo-axis" d="M28,160 H292 M160,28 V292"/>
        <text class="geo-axis-label" x="288" y="178">u</text><text class="geo-axis-label" x="170" y="37">v</text>`}
      <circle class="geo-origin" cx="160" cy="160" r="3"/>
      ${line ? '' : `<path class="geo-area" d="M160,160 L${ax},${ay} L${sx},${sy} L${bx},${by}Z"/>`}
    </g>
    ${dots}
    <g>
      ${vector(ax, ay, 'a', first)}
      ${vector(bx, by, 'b', second)}
      ${arc || ''}
    </g>
  </svg>`;
}

function mountConcept(root, sample) {
  const {kind, grid, layer, head, operation, subject, images} = sample;
  const line = kind === 'line';
  const type = line ? 'Line' : 'Plane';
  root.className = 'geo-concept-figure';
  root.dataset.kind = kind;
  root.innerHTML = `
    <header class="geo-concept-header">
      <h3>${type} operation</h3>
    </header>
    <button class="geo-expand-button" type="button" data-concept-expand aria-expanded="false" aria-controls="concept-${kind}-projections">Enlarge example</button>
    <div class="geo-concept-panels" id="concept-${kind}-projections" role="group" aria-label="${type} operation image and token projections">
      <figure class="geo-image-column">
        <p class="geo-gallery-label">${line ? 'Signed projection' : 'Projection angle'}</p>
        <div class="geo-image">
          <img data-concept-image width="224" height="224" alt="">
          <div class="geo-patches" data-concept-patches role="group" aria-label="${type} operation image patches. Use arrow keys to move and Enter to select."></div>
          <span class="geo-patch-cue" aria-hidden="true">Select two patches</span>
        </div>
        <figcaption class="geo-concept-caption">
          ${line
            ? '<span class="line-text">−</span><span class="geo-sign-scale" aria-hidden="true"></span><span class="plane-text">+</span>'
            : '<span>0°</span><span class="geo-hue-swatch" aria-hidden="true"></span><span>360°</span>'}
        </figcaption>
      </figure>
      <figure class="geo-plot-column">
        <p class="geo-gallery-label">Projected tokens</p>
        <div class="geo-plot geo-concept-plot" data-concept-plot></div>
        <figcaption class="geo-concept-caption geo-rule-caption">${line ? 'Dot product on a line' : 'Signed area on a plane'}</figcaption>
      </figure>
    </div>
    <div class="geo-patch-readout">
      <div data-concept-measures></div>
    </div>`;
  const address = document.createElement('code');
  address.className = 'worked-address';
  address.textContent = `(L${layer}H${head}${line ? 'L' : 'P'}${operation})`;
  // Preserve the published glyph spacing by keeping the separator as its own text node.
  root.querySelector('.geo-concept-header h3').append(' ', address);
  const selected = [];
  let coordinates;
  let activeRole;
  let focused;
  let hovered;
  const patches = root.querySelector('[data-concept-patches]');
  const picture = root.querySelector('[data-concept-image]');
  const plot = root.querySelector('[data-concept-plot]');
  const measures = root.querySelector('[data-concept-measures]');
  const expand = root.querySelector('[data-concept-expand]');
  expand.addEventListener('click', () => {
    const expanded = expand.getAttribute('aria-expanded') !== 'true';
    root.classList.toggle('is-expanded', expanded);
    expand.setAttribute('aria-expanded', String(expanded));
    expand.textContent = expanded ? 'Compact view' : 'Enlarge example';
  });
  const asset = name => new URL(`./assets/${name}`, import.meta.url);
  function drawPlot() {
    const [first, second] = selected.map(index => coordinates[index]);
    plot.innerHTML = plotMarkup({kind, first, second, coordinates, id: `concept-${kind}-plot`, selected, hovered});
    measures.innerHTML = measuresMarkup(kind, first, second);
  }

  function updatePatches() {
    Array.from(patches.children).forEach((patch, index) => {
      const role = selected.indexOf(index);
      patch.dataset.role = role < 0 ? '' : role;
      patch.classList.toggle('geo-patch-focus', index === hovered);
      const label = `Row ${Math.floor(index / grid) + 1}, column ${index % grid + 1}`;
      patch.setAttribute('aria-label', role < 0 ? label : `${label}, ${role === 0 ? 'first patch' : 'second patch'}`);
      patch.setAttribute('aria-pressed', String(role >= 0));
      patch.tabIndex = index === focused ? 0 : -1;
      patch.textContent = role < 0 ? '' : role === 0 ? 'x' : 'y';
    });
  }

  function choose(index) {
    root.classList.add('has-user-selection');
    if (selected.includes(index)) {
      activeRole = 1 - selected.indexOf(index);
      updatePatches();
      return;
    }
    selected[activeRole] = index;
    activeRole = 1 - activeRole;
    focused = index;
    updatePatches();
    drawPlot();
  }

  function hover(index) {
    if (hovered === index) return;
    hovered = index;
    updatePatches();
    const points = plot.querySelectorAll('[data-plot-patch]');
    points.forEach((point, i) => {
      point.classList.toggle('geo-dot-focus', i === index);
      point.setAttribute('r', i === index ? 5 : selected.includes(i) ? 4 : 2.4);
    });
  }

  function selectImage(index) {
    const {thumbnail, coordinates: projections} = images[index];
    coordinates = projections;
    picture.src = asset(thumbnail);
    picture.alt = `${subject}, image ${index + 1}`;

    const norms = coordinates.map(projection => Math.hypot(...projection));
    const maximum = Math.max(1e-10, ...norms);
    // Start from the strongest token, then show a contrasting line projection or
    // the token forming the largest plane area. This only selects the initial view.
    selected[0] = norms.indexOf(Math.max(...norms));
    const primary = coordinates[selected[0]];
    const comparisons = coordinates.map((projection, patch) => {
      if (patch === selected[0]) return -Infinity;
      return line ? Math.abs(primary[0] - projection[0]) : Math.abs(measure(kind, primary, projection).score);
    });
    selected[1] = comparisons.indexOf(Math.max(...comparisons));
    activeRole = 0;
    focused = selected[0];
    hovered = -1;
    patches.innerHTML = coordinates.map(([x, y], patch) => {
      const opacity = 0.75 * norms[patch] / maximum;
      const color = line ? (x < 0 ? projectionPalette.negative : projectionPalette.positive).join(' ') : `${hue(x, y)} 88% 49%`;
      const wash = line ? `rgb(${color} / ${opacity})` : `hsl(${color} / ${opacity})`;
      return `<button type="button" data-patch="${patch}" style="--wash:${wash}"></button>`;
    }).join('');
    updatePatches();
    drawPlot();
  }

  patches.style.setProperty('--geo-grid', grid);
  patches.addEventListener('click', event => {
    const patch = event.target.closest('[data-patch]');
    if (patch) choose(Number(patch.dataset.patch));
  });
  for (const event of ['pointerover', 'focusin']) {
    patches.addEventListener(event, e => {
      const patch = e.target.closest('[data-patch]');
      if (patch) hover(Number(patch.dataset.patch));
    });
  }
  patches.addEventListener('pointerleave', () => hover(-1));
  patches.addEventListener('keydown', event => {
    const directions = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -grid, ArrowDown: grid};
    if (!(event.key in directions)) return;
    event.preventDefault();
    focused = Math.min(coordinates.length - 1, Math.max(0, focused + directions[event.key]));
    updatePatches();
    patches.children[focused].focus();
  });
  plot.addEventListener('pointerover', event => {
    if ('plotPatch' in event.target.dataset) hover(Number(event.target.dataset.plotPatch));
  });
  plot.addEventListener('pointerleave', () => hover(-1));
  plot.addEventListener('click', event => {
    if ('plotPatch' in event.target.dataset) choose(Number(event.target.dataset.plotPatch));
  });
  selectImage(sample.default);

}

const concept = document.querySelector('#method-example');
if (concept) {
  try {
    const response = await fetch(new URL('./assets/worked-arch-projections.json', import.meta.url));
    if (!response.ok) throw new Error('Projection data could not be loaded');
    const samples = await response.json();
    const panels = samples.map(sample => {
      const panel = document.createElement('section');
      mountConcept(panel, sample);
      return panel;
    });
    const header = document.createElement('header');
    header.className = 'clevr-bar worked-widget-header';
    const title = document.createElement('h3');
    title.textContent = 'Worked example: line and plane operations';
    const explanation = document.createElement('p');
    explanation.className = 'clevr-guide';
    explanation.textContent = 'Two CLIP-B operations (addresses in parentheses) on the same image. For the line operation, red indicates a positive projection and blue a negative one; for the plane operation, hue gives the projection angle.';
    header.append(title, explanation);
    concept.classList.add('geo-concept');
    concept.replaceChildren(header, ...panels);
  } catch (error) {
    concept.textContent = 'The worked example could not be loaded.';
    console.error(error);
  }
}
