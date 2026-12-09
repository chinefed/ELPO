// A head cell contains every line and plane. The highlighted operation uses the same coordinates.
const headMargin = 21;
const operationsPerRow = 16;
const cellPadding = 3;
const operationGap = 2.45;

export function operationPosition(layer, head, kind, operation, lineCount, cellSize) {
  const column = operation % operationsPerRow;
  const row = Math.floor(operation / operationsPerRow);
  const kindOffset = kind === 'plane' ? Math.ceil(lineCount / operationsPerRow) * operationGap + 3 : 0;
  return [
    headMargin + head * cellSize + cellPadding + column * operationGap,
    headMargin + layer * cellSize + cellPadding + row * operationGap + kindOffset,
  ];
}

export function drawModel(canvas, data) {
  const context = canvas.getContext('2d');
  const maxRows = Math.max(...data.operationCounts.flat().map(({ line, plane }) =>
    Math.ceil(line / operationsPerRow) + Math.ceil(plane / operationsPerRow)));
  const cellSize = Math.max(45, Math.ceil(2 * cellPadding + maxRows * operationGap + 3));
  const width = headMargin + data.heads * cellSize;
  const height = headMargin + data.layers * cellSize;
  const scale = Math.min(2, 4096 / Math.max(width, height));
  canvas.width = width * scale;
  canvas.height = height * scale;
  context.scale(scale, scale);
  context.fillStyle = '#f9faf7';
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#555b53';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = '15px monospace';
  for (let head = 0; head < data.heads; head++) {
    context.fillText(head, headMargin + (head + .5) * cellSize, headMargin / 2);
  }
  for (let layer = 0; layer < data.layers; layer++) {
    context.fillText(layer, headMargin / 2, headMargin + (layer + .5) * cellSize);
    for (let head = 0; head < data.heads; head++) {
      const counts = data.operationCounts[layer][head];
      context.strokeStyle = '#d7dad3';
      context.strokeRect(headMargin + head * cellSize, headMargin + layer * cellSize, cellSize, cellSize);
      for (const kind of ['line', 'plane']) {
        context.fillStyle = '#bfc6bb';
        for (let index = 0; index < counts[kind]; index++) {
          const [x, y] = operationPosition(layer, head, kind, index, counts.line, cellSize);
          context.fillRect(x, y, 1.6, 1.6);
        }
      }
    }
  }
  return { width, height, cellSize };
}

