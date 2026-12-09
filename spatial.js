import { projectionPalette as mapColors } from './projection-palette.js';
const asset = (name) => new URL(`./assets/${name}`, import.meta.url);
const methods = ['lpd', 'svd'];
const methodLabels = ['ELPO plane', 'SVD mode'];
const axes = [
  { key: 'left_right', title: 'Left / right', negative: 'Left', positive: 'Right' },
  { key: 'above_below', title: 'Above / below', negative: 'Above', positive: 'Below' },
];
const percent = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 1 });

async function getAsset(name, format) {
  const response = await fetch(asset(name));
  if (!response.ok) throw new Error(`Could not load ${name}`);
  return response[format]();
}

function heatColor(value) {
  const end = value < 0 ? mapColors.negative : mapColors.positive;
  const amount = Math.abs(value) * 0.72;
  return `rgb(${mapColors.neutral.map((start, i) => Math.round(start + amount * (end[i] - start))).join(',')})`;
}

function paintMap(canvas, buffer, { axis, method, query, grid, polarity }) {
  const count = grid * grid;
  const cell = canvas.width / grid;
  // Stored bytes: method → axis → query patch → target patch, all row-major.
  const offset = (method * axes.length + axis) * count * count + query * count;
  const context = canvas.getContext('2d');
  for (let index = 0; index < count; index += 1) {
    const value = (buffer[offset + index] / 127.5 - 1) * polarity;
    context.fillStyle = heatColor(value);
    context.fillRect((index % grid) * cell, Math.floor(index / grid) * cell, cell, cell);
  }
  const x = (query % grid) * cell;
  const y = Math.floor(query / grid) * cell;
  context.fillStyle = '#f7cb58';
  context.fillRect(x, y, cell, cell);
  context.strokeStyle = '#533912';
  context.lineWidth = 2;
  context.strokeRect(x + 1, y + 1, cell - 2, cell - 2);
}

function setupMap(root, axis, buffer, { operations, grid }) {
  const { key, title, negative, positive } = axes[axis];
  root.innerHTML = `<div class="spatial-card-head">
    <h3>${title}</h3>
  </div>
  <div class="spatial-panels">${methodLabels.map((label, index) => {
    const spec = operations[methods[index]][key];
    return `<figure>
      <figcaption><strong>${label}</strong><code class="spatial-address" title="Layer ${spec.layer}, head ${spec.head}, ${index === 0 ? 'plane' : 'singular mode'} ${spec.operation} (zero-based)">(L${spec.layer}H${spec.head}${index === 0 ? 'P' : 'S'}${spec.operation})</code><span>${percent.format(spec.balancedAccuracy)} balanced accuracy</span></figcaption>
      <canvas width="256" height="256" tabindex="0" role="img" aria-label="${label} ${title} mean prediction map"></canvas>
    </figure>`;
  }).join('')}</div>
  <div class="spatial-legend" aria-label="Color scale for mean prediction">
    <span>${negative}</span><span class="spatial-scale"></span><span>${positive}</span>
    <span class="spatial-query-key">Query</span>
  </div>`;
  const canvases = [...root.querySelectorAll('canvas')];
  // Patch coordinates are [column, row]; animation advances along this card's axis.
  let selected = axis === 0 ? [0, Math.floor(grid / 2)] : [Math.floor(grid / 2), 0];

  function render() {
    const query = selected[1] * grid + selected[0];
    canvases.forEach((canvas, index) => {
      paintMap(canvas, buffer, { axis, method: index, query, grid, polarity: operations[methods[index]][key].polarity });
      canvas.setAttribute('aria-label', `${methodLabels[index]} ${title} map. Query row ${selected[1] + 1}, column ${selected[0] + 1}. Use arrow keys to move the query.`);
    });
  }
  function choosePatch(column, row) {
    const clamp = (value) => Math.min(grid - 1, Math.max(0, value));
    selected = [clamp(column), clamp(row)];
    render();
  }
  const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  canvases.forEach((canvas) => {
    canvas.addEventListener('click', (event) => {
      const rect = canvas.getBoundingClientRect();
      choosePatch(
        Math.floor((event.clientX - rect.left) / rect.width * grid),
        Math.floor((event.clientY - rect.top) / rect.height * grid),
      );
    });
    canvas.addEventListener('keydown', (event) => {
      const direction = directions[event.key];
      if (!direction) return;
      event.preventDefault();
      choosePatch(selected[0] + direction[0], selected[1] + direction[1]);
    });
  });
  render();
  return () => {
    selected[axis] = (selected[axis] + 1) % grid;
    render();
  };
}

const views = document.querySelector('#spatial-views');

if (views) {
  Promise.all([getAsset('positional-signs.bin', 'arrayBuffer'), getAsset('positional-meta.json', 'json')])
    .then(([source, meta]) => {
      const values = new Uint8Array(source);
      if (values.length !== methods.length * axes.length * meta.grid ** 4) throw new Error('Invalid sign map size');
      views.innerHTML = `<div class="spatial-view-grid"></div>
        <p class="spatial-caption">The yellow square is the query patch. Each cell shows the mean direction predicted for a target patch on held-out PASCAL VOC images. Pale cells indicate less agreement across images. Click a map to move the query to a specific patch.</p>`;
      const grid = views.querySelector('.spatial-view-grid');
      const advance = axes.map((_, index) => {
        const card = document.createElement('article');
        card.className = 'spatial-card';
        grid.append(card);
        return setupMap(card, index, values, meta);
      });
      const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
      let visible = !('IntersectionObserver' in window);
      let timer;
      function updateMotion() {
        clearInterval(timer);
        if (visible && !document.hidden && !motionPreference.matches) timer = setInterval(() => advance.forEach(step => step()), 380);
      }
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(([entry]) => {
          visible = entry.isIntersecting;
          updateMotion();
        }).observe(grid);
      }
      motionPreference.addEventListener('change', updateMotion);
      document.addEventListener('visibilitychange', updateMotion);
      updateMotion();
    })
    .catch((error) => {
      views.textContent = 'The positional maps could not be loaded.';
      console.error(error);
    });
}
