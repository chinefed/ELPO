import { drawModel, operationPosition } from './clevr-model.js';
import { relationHolds } from './operation-math.js';

const container = document.querySelector('#clevr-demo');
const svgNamespace = 'http://www.w3.org/2000/svg';
// Stable published scene order: 000040, 000056, 000147, 000016.
const sceneDisplayOrder = [3, 1, 2, 0];
function svgElement(name, attributes) {
  const element = document.createElementNS(svgNamespace, name);
  for (const [attribute, value] of Object.entries(attributes)) element.setAttribute(attribute, value);
  return element;
}

const polarityLabels = {
  same_color: ['Different colors', 'Same color'],
  same_shape: ['Different shapes', 'Same shape'],
  same_material: ['Different materials', 'Same material'],
  same_size: ['Different sizes', 'Same size'],
};

// A model change disposes the old observer and rebuilds this one widget.
function mount(data, models, modelIndex = 0, selection = {}) {
  const model = models[modelIndex];
  container.innerHTML = `
    <div class="clevr-bar"><h3>CLEVR relation prediction with ELPO</h3></div>
    <div class="clevr-model-picker">
      <div class="clevr-model-control">
        <div class="clevr-model-options" role="group" aria-label="CLEVR model family"></div>
      </div>
      <div class="clevr-model-control clevr-size-control">
        <div class="clevr-model-options" role="group" aria-label="CLEVR model size"></div>
      </div>
      <span class="clevr-model-architecture" aria-label="Model architecture">${data.layers} layers × ${data.heads} heads</span>
    </div>
    <p class="clevr-panel-swipe-hint"><strong>Scroll horizontally to explore</strong><br>Image &amp; question → Conversation → Frozen encoder</p>
    <div class="clevr-panel-viewport" tabindex="0" role="region" aria-label="Image input, conversation, and frozen encoder panels. Scroll horizontally on narrow screens.">
    <div class="clevr-layout">
      <section class="clevr-panel">
        <h4><span class="clevr-panel-number">01</span> Image &amp; question</h4>
        <p class="clevr-panel-description">Select two objects and choose a question.</p>
        <div class="clevr-gallery" role="group" aria-label="Choose a CLEVR scene"></div>
        <div class="clevr-stage"><img alt="Rendered CLEVR validation scene"></div>
        <p class="clevr-controls-label" aria-live="polite"></p>
        <div class="clevr-chat-form">
          <div class="clevr-question-bubbles" role="group" aria-label="Questions about objects A and B"></div>
        </div>
      </section>
      <section class="clevr-vqa-panel">
        <div class="clevr-vqa-body">
          <section class="clevr-panel clevr-conversation-panel">
            <h4><span class="clevr-panel-number">02</span> Conversation</h4>
            <p class="clevr-chat-subtitle">Answers are read from ELPO responses.</p>
            <div class="clevr-chat-log" role="log" aria-label="Selected images, questions, and model-predicted answers" aria-live="polite"></div>
          </section>
          <section class="clevr-panel clevr-model-panel">
            <h4><span class="clevr-panel-number">03</span> Frozen model</h4>
            <p class="clevr-panel-description">Trace each answer to an elementary operation.</p>
            <div class="clevr-readout">
              <div class="clevr-map-wrap"><span class="clevr-axis-heads">Heads</span><span class="clevr-axis-layers">Layers</span><div class="clevr-map"><canvas role="img" aria-label="Operations grouped by layer and head"></canvas></div></div>
            </div>
            <section class="clevr-source-readout">
              <div class="clevr-readout-history" hidden aria-live="polite"></div>
            </section>
          </section>
          <svg class="clevr-answer-links" aria-hidden="true"></svg>
        </div>
      </section>
    </div>
    </div>
    <footer class="clevr-credit">Images from <a href="https://cs.stanford.edu/people/jcjohns/clevr/">CLEVR v1.0</a> by Johnson et al., <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</footer>`;
  const get = selector => container.querySelector(selector);
  const jointBody = get('.clevr-vqa-body');
  const questionComposer = get('.clevr-chat-form');
  const stage = get('.clevr-stage');
  const image = get('.clevr-stage img');
  const overlay = svgElement('svg', { role: 'group', 'aria-label': 'Select objects A and B' });
  stage.append(overlay);
  const gallery = get('.clevr-gallery');
  const familyOptions = get('[aria-label="CLEVR model family"]');
  const sizeOptions = get('[aria-label="CLEVR model size"]');
  if (container.dataset.guide) {
    const guide = document.createElement('p');
    guide.className = 'clevr-guide';
    guide.textContent = container.dataset.guide;
    container.querySelector('.clevr-bar').append(guide);
  }
  const modelButtons = [];
  const stageMessage = get('.clevr-controls-label');
  const map = get('.clevr-map');
  const size = drawModel(get('canvas'), data);
  const chat = get('.clevr-chat-log');
  const questionBubbles = get('.clevr-question-bubbles');
  let currentPredictions = [];
  // Inverse questions flip the selected operation's interpretation, never its score.
  const questionTemplates = [
    {id: 'left', relation: 'right_of', invert: true, question: 'Is A to the left of B?', yes: 'A is to the left of B.', no: 'A is to the right of B.'},
    {id: 'right', relation: 'right_of', question: 'Is A to the right of B?', yes: 'A is to the right of B.', no: 'A is to the left of B.'},
    {id: 'front', relation: 'in_front_of', question: 'Is A in front of B?', yes: 'A is in front of B.', no: 'A is behind B.'},
    {id: 'behind', relation: 'in_front_of', invert: true, question: 'Is A behind B?', yes: 'A is behind B.', no: 'A is in front of B.'},
    {id: 'larger', relation: 'larger_than', question: 'Is A larger than B?', yes: 'A is larger than B.', no: 'A is smaller than B.'},
    {id: 'smaller', relation: 'larger_than', invert: true, question: 'Is A smaller than B?', yes: 'A is smaller than B.', no: 'A is larger than B.'},
    {id: 'shape', relation: 'same_shape', question: 'Do A and B have the same shape?', yes: 'They have the same shape.', no: 'They have different shapes.'},
    {id: 'color', relation: 'same_color', question: 'Do A and B have the same color?', yes: 'They have the same color.', no: 'They have different colors.'},
    {id: 'material', relation: 'same_material', question: 'Do A and B have the same material?', yes: 'They have the same material.', no: 'They have different materials.'},
    {id: 'size', relation: 'same_size', question: 'Do A and B have the same size?', yes: 'They have the same size.', no: 'They have different sizes.'},
  ];
  const metrics = new Map(data.metrics.map(metric => [metric.relation, metric]));
  const objects = new Map();
  const badgeLayer = svgElement('g', { class: 'clevr-badge-layer' });
  let sceneIndex = selection.scene ?? 0;
  let scene;
  let source = null;
  let target = null;
  let markers = [];
  const answerEvidence = [];
  let inspectedEvidence = null;
  const operationNote = get('.clevr-readout-history');
  const answerLinks = get('.clevr-answer-links');
  chat.addEventListener('scroll', () => {
    // Scrolling follows the reading position, even if an old answer retains focus.
    inspectedEvidence = null;
    drawAnswerLink();
  });
  const observer = new ResizeObserver(drawAnswerLink);
  observer.observe(jointBody);

  function drawAnswerLink() {
    answerLinks.replaceChildren();
    const viewport = chat.getBoundingClientRect();
    const bounds = jointBody.getBoundingClientRect();
    const modelBounds = map.getBoundingClientRect();
    answerLinks.setAttribute('viewBox', `0 0 ${bounds.width} ${bounds.height}`);
    const visibleEvidence = [];
    const readingY = (viewport.top + viewport.bottom) / 2;
    let readingEvidence = null;
    let nearestDistance = Infinity;
    for (const evidence of answerEvidence) {
      const {answer, prediction} = evidence;
      if (!answer.isConnected) continue;
      const bubble = answer.getBoundingClientRect();
      if (bubble.bottom <= viewport.top || bubble.top >= viewport.bottom) continue;
      visibleEvidence.push(evidence);
      const distance = Math.abs((bubble.top + bubble.bottom) / 2 - readingY);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        readingEvidence = evidence;
      }
      const counts = data.operationCounts[prediction.layer][prediction.head];
      const [opX, opY] = operationPosition(prediction.layer, prediction.head, prediction.kind, prediction.operation, counts.line, size.cellSize);
      const x = modelBounds.left - bounds.left + (opX + .8) / size.width * modelBounds.width;
      const y = modelBounds.top - bounds.top + (opY + .8) / size.height * modelBounds.height;
      const endX = bubble.right - bounds.left;
      const endY = Math.max(viewport.top + 8, Math.min(viewport.bottom - 8, bubble.top + bubble.height / 2)) - bounds.top;
      const bend = endX + (x - endX) * .5;
      evidence.path = svgElement('path', {
        class: `${prediction.kind}-text`,
        d: `M${x} ${y} C${bend} ${y},${bend} ${endY},${endX} ${endY}`,
      });
      answerLinks.append(evidence.path);
      evidence.dot = svgElement('circle', {class: `clevr-operation-dot ${prediction.kind}-text`, cx: x, cy: y, r: 3});
    }
    // A later bubble peeking into view must not hide the first or latest answer.
    if (chat.scrollTop <= 1) readingEvidence = visibleEvidence[0];
    else if (chat.scrollHeight - chat.clientHeight - chat.scrollTop <= 1) readingEvidence = visibleEvidence.at(-1);
    const inspected = visibleEvidence.includes(inspectedEvidence) ? inspectedEvidence : readingEvidence;
    markers.forEach(({marker, address}) => marker.classList.toggle('is-focused-operation', address === inspected?.prediction.address));
    visibleEvidence.forEach(evidence => {
      const active = evidence === inspected;
      evidence.path.classList.toggle('is-active', active);
      evidence.dot.classList.toggle('is-active', active);
      evidence.dot.setAttribute('r', active ? '4.5' : '3');
      answerLinks.append(evidence.dot);
    });
    answerEvidence.forEach(evidence => {
      evidence.info.classList.toggle('is-active', evidence === inspected);
      evidence.answer.classList.toggle('is-traced', evidence === inspected);
    });
    operationNote.hidden = !answerEvidence.length;
    syncReadoutHistory();
  }

  let centeredReadout = null;
  function syncReadoutHistory() {
    const selected = operationNote.querySelector('.is-active');
    if (!selected || selected === centeredReadout) return;
    centeredReadout = selected;
    const top = selected.offsetTop - (operationNote.clientHeight - selected.offsetHeight) / 2;
    operationNote.scrollTo({top: Math.max(0, top), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
  }

  function renderSelection() {
    badgeLayer.replaceChildren();
    for (const object of objects.values()) {
      const role = object.id === source ? 'a' : object.id === target ? 'b' : '';
      object.shape.dataset.role = role;
      object.shape.setAttribute('aria-pressed', String(Boolean(role)));
      object.shape.setAttribute('aria-label', role ? `Object ${object.id + 1}, selected as ${role.toUpperCase()}` : `Select object ${object.id + 1}`);
      if (!role) continue;
      const badge = svgElement('g', { class: 'clevr-badge', transform: `translate(${object.x} ${object.y})` });
      const circle = svgElement('circle', { r: 12, fill: role === 'a' ? '#096f5e' : '#80519b' });
      const letter = svgElement('text', {});
      letter.textContent = role.toUpperCase();
      badge.append(circle, letter);
      badgeLayer.append(badge);
    }
  }

  function playSelectionEffect() {
    if (source === null || target === null || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    stage.querySelector('.clevr-shine')?.remove();
    const shine = document.createElement('span');
    shine.className = 'clevr-shine';
    shine.setAttribute('aria-hidden', 'true');
    shine.addEventListener('animationend', () => shine.remove(), { once: true });
    stage.append(shine);
    markers.forEach(({ marker }, index) => {
      marker.style.animationDelay = `${160 + index * 45}ms`;
      marker.classList.add('clevr-marker-pulse');
    });
  }

  function render() {
    stage.querySelector('.clevr-shine')?.remove();
    renderSelection();
    questionComposer.hidden = source === null || target === null;
    for (const { marker } of markers) marker.remove();
    markers = [];
    if (target === null) {
      stageMessage.textContent = source === null ? 'Choose object A, then object B.' : 'Now choose object B.';
      currentPredictions = [];
      if (!chat.children.length) chat.innerHTML = '<p class="clevr-chat-empty">Select objects A and B in the image to start a conversation.</p>';
      questionBubbles.querySelectorAll('button').forEach(button => button.disabled = true);
      return;
    }
    stageMessage.textContent = '';
    const predictions = scene.pairs[`${source}-${target}`];
    const sorted = [...predictions].sort((a, b) => a.layer - b.layer || a.head - b.head || a.operation - b.operation);
    for (const prediction of sorted) {
      const marker = document.createElement('span');
      marker.className = `clevr-map-marker ${prediction.kind}-text`;
      marker.setAttribute('aria-hidden', 'true');
      const counts = data.operationCounts[prediction.layer][prediction.head];
      const [x, y] = operationPosition(prediction.layer, prediction.head, prediction.kind, prediction.operation, counts.line, size.cellSize);
      marker.style.left = `${100 * (x + .8) / size.width}%`;
      marker.style.top = `${100 * (y + .8) / size.height}%`;
      map.append(marker);
      markers.push({ marker, address: prediction.address });
    }
    drawAnswerLink();
    currentPredictions = predictions;
    if (!chat.children.length) chat.innerHTML = '<p class="clevr-chat-empty">Send your first image and question.</p>';
    questionBubbles.replaceChildren();
    const directionalRows = new Map();
    // Ground truth controls question availability only; it never supplies an answer.
    const differentSizes = scene.objects.find(object => object.id === source).size !== scene.objects.find(object => object.id === target).size;
    for (const template of questionTemplates.filter(q => predictions.some(p => p.relation === q.relation) && (q.relation !== 'larger_than' || differentSizes))) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'clevr-question-bubble';
      button.dataset.question = template.id;
      button.setAttribute('aria-pressed', 'false');
      button.textContent = template.question;
      button.addEventListener('click', () => {
        questionBubbles.querySelectorAll('button').forEach(other => other.setAttribute('aria-pressed', String(other === button)));
        answerQuestion(template);
      });
      if (['right_of', 'in_front_of', 'larger_than'].includes(template.relation)) {
        if (!directionalRows.has(template.relation)) {
          const row = document.createElement('div');
          row.className = 'clevr-question-pair';
          directionalRows.set(template.relation, row);
          questionBubbles.append(row);
        }
        directionalRows.get(template.relation).append(button);
      } else {
        questionBubbles.append(button);
      }
    }
  }

  function appendPairMessage() {
    chat.querySelector('.clevr-chat-empty')?.remove();
    const message = document.createElement('figure');
    message.className = 'clevr-chat-image-message';
    const snapshot = document.createElement('div');
    snapshot.className = 'clevr-chat-scene';
    const photo = image.cloneNode();
    photo.alt = 'CLEVR scene with the selected objects marked A and B';
    const marks = overlay.cloneNode(true);
    marks.setAttribute('aria-hidden', 'true');
    marks.removeAttribute('role');
    marks.removeAttribute('aria-label');
    marks.querySelectorAll('[tabindex]').forEach(node => { node.removeAttribute('tabindex'); node.removeAttribute('role'); });
    marks.querySelectorAll('.clevr-object:not([data-role="a"]):not([data-role="b"])').forEach(path => path.remove());
    snapshot.append(photo, marks);
    message.append(snapshot);
    return message;
  }

  function answerQuestion(template) {
    const prediction = currentPredictions.find(p => p.relation === template?.relation);
    if (!prediction || target === null) return;
    // Scene annotations supply the verdict only; the answer comes from the operation sign.
    const holds = relationHolds(prediction.sign, metrics.get(prediction.relation).positiveMeansRelation);
    const yes = template.invert ? !holds : holds;
    chat.querySelector('.clevr-chat-empty')?.remove();
    const exchange = document.createElement('div');
    exchange.className = 'clevr-chat-exchange';
    const question = document.createElement('p');
    question.className = 'clevr-chat-question';
    question.textContent = template.question;
    const userMessage = document.createElement('div');
    userMessage.className = 'clevr-chat-user-message';
    const attachment = appendPairMessage();
    userMessage.append(attachment);
    userMessage.append(question);
    const answer = document.createElement('div');
    answer.className = `clevr-chat-answer ${prediction.correct ? 'is-correct' : 'is-incorrect'}`;
    const label = document.createElement('span');
    label.className = 'clevr-chat-answer-label';
    label.textContent = model.label.replace(/-([BLH])$/, (_, size) => ` ${{B: 'Base', L: 'Large', H: 'Huge'}[size]}`);
    const modelDisplayName = label.textContent;
    const verdict = document.createElement('span');
    verdict.className = 'clevr-answer-verdict';
    verdict.textContent = prediction.correct ? '✓ Correct' : '✕ Wrong';
    verdict.title = prediction.correct ? 'Matches scene annotation' : 'Does not match scene annotation';
    verdict.setAttribute('aria-label', prediction.correct ? 'Correct: matches scene annotation' : 'Incorrect: does not match scene annotation');
    label.append(verdict);
    const address = document.createElement('code');
    address.className = `${prediction.kind}-text`;
    address.textContent = prediction.address;
    const text = document.createElement('p');
    text.textContent = `${yes ? 'Yes.' : 'No.'} ${yes ? template.yes : template.no}`;
    answer.append(label, text);
    const operationInfo = document.createElement('div');
    operationInfo.className = `clevr-chat-operation-info clevr-readout-entry ${prediction.kind}-readout`;
    const computation = document.createElement('p');
    computation.className = 'clevr-computation';
    const responseSign = document.createElement('strong');
    responseSign.className = 'clevr-response-sign';
    responseSign.textContent = prediction.sign > 0 ? 'positive sign\u00a0(+)' : 'negative sign\u00a0(−)';
    const relation = document.createElement('strong');
    const modelName = document.createElement('span');
    modelName.textContent = modelDisplayName;
    if (prediction.relation.startsWith('same_')) {
      relation.textContent = polarityLabels[prediction.relation][Number(holds)].toLowerCase();
      computation.append('Read operation ', address, ' in ', modelName, '. Its ', responseSign, ' indicates that the two selected objects have ', holds ? 'the ' : '', relation, '.');
    } else {
      relation.textContent = (yes ? template.yes : template.no).replace(/\.$/, '');
      computation.append('Read operation ', address, ' in ', modelName, '. Its ', responseSign, ' indicates that ', relation, '.');
    }
    operationInfo.append(computation);
    const evidence = {answer, prediction, info: operationInfo};
    answerEvidence.push(evidence);
    operationNote.append(operationInfo);
    operationInfo.tabIndex = 0;
    operationInfo.setAttribute('aria-label', `Trace question ${answerEvidence.length} to ${prediction.address}`);
    inspectedEvidence = evidence;
    answer.tabIndex = 0;
    const inspect = () => {
      if (inspectedEvidence === evidence) return;
      inspectedEvidence = evidence;
      drawAnswerLink();
      syncReadoutHistory();
    };
    // Pointer movement expresses intent; scroll-induced pointer entry does not.
    operationInfo.addEventListener('pointermove', inspect);
    operationInfo.addEventListener('focus', inspect);
    answer.addEventListener('pointermove', inspect);
    // Native focus scrolling runs before this frame; restore the requested trace afterward.
    answer.addEventListener('focus', () => requestAnimationFrame(inspect));
    answer.addEventListener('click', inspect);
    exchange.append(userMessage, answer);
    chat.append(exchange);
    playSelectionEffect();

    chat.scrollTop = chat.scrollHeight;
    requestAnimationFrame(() => { drawAnswerLink(); syncReadoutHistory(); });
  }

  function selectObject(id) {
    if (target !== null || source === null) {
      source = id;
      target = null;
    } else if (source !== id) {
      target = id;
    } else {
      stageMessage.textContent = 'Choose a different object for B.';
      return;
    }
    render();
  }

  function selectScene(index, selectedSource = null, selectedTarget = null) {
    sceneIndex = index;
    scene = data.scenes[index];
    for (const button of gallery.children) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.scene) === index));
    }
    source = selectedSource;
    target = selectedTarget;
    objects.clear();
    overlay.replaceChildren();
    overlay.setAttribute('viewBox', `0 0 ${scene.width} ${scene.height}`);
    image.width = scene.width;
    image.height = scene.height;
    image.src = new URL(`./assets/${scene.image}`, import.meta.url);
    for (const object of scene.objects) {
      const shape = svgElement('path', { d: object.path, class: 'clevr-object' });
      const title = svgElement('title', {});
      title.textContent = `Object ${object.id + 1}`;
      shape.append(title);
      shape.setAttribute('role', 'button');
      shape.setAttribute('tabindex', '0');
      shape.addEventListener('click', () => selectObject(object.id));
      shape.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          selectObject(object.id);
        }
      });
      overlay.append(shape);
      objects.set(object.id, { ...object, shape });
    }
    overlay.append(badgeLayer);
    render();
  }

  sceneDisplayOrder.forEach(index => {
    const entry = data.scenes[index];
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.scene = String(index);
    button.setAttribute('aria-label', `Scene ${index + 1}, ${entry.objects.length} objects`);
    const thumbnail = document.createElement('img');
    thumbnail.src = new URL(`./assets/${entry.image}`, import.meta.url);
    thumbnail.alt = '';
    thumbnail.width = entry.width;
    thumbnail.height = entry.height;
    button.append(thumbnail);
    button.addEventListener('click', () => {
      if (index !== sceneIndex) selectScene(index);
    });
    gallery.append(button);
  });
  selectScene(selection.scene ?? sceneDisplayOrder[0], selection.source, selection.target);
  async function changeModel(next, group) {
    if (next === modelIndex || !models[next].available) return;
    modelButtons.forEach(({ button }) => { button.disabled = true; });
    try {
      const modelData = await loadModel(models[next]);
      const state = { scene: sceneIndex, source, target };
      observer.disconnect();
      mount(modelData, models, next, state);
      if (group) container.querySelector(`[aria-label="${group.getAttribute('aria-label')}"] [aria-pressed="true"]`).focus({ preventScroll: true });
    } catch (error) {
      console.error(error);
      modelButtons.forEach(({ button, available }) => { button.disabled = !available; });
      stageMessage.textContent = 'The selected model could not load. The current model is still shown.';
    }
  }
  function addModelChoice(group, label, active, index, exists = true) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    const available = index >= 0;
    button.disabled = !available;
    if (!available) {
      button.classList.add('clevr-model-unavailable');
      button.title = exists ? 'Coming soon' : 'Not evaluated for this model';
      button.setAttribute('aria-label', `${label} (${button.title.toLowerCase()})`);
    }
    button.setAttribute('aria-pressed', String(active));
    button.addEventListener('click', () => changeModel(index, group));
    group.append(button);
    modelButtons.push({ button, available });
  }

  for (const family of new Set(models.map(entry => entry.family))) {
    const hasFamily = entry => entry.available && entry.family === family;
    const sameSize = models.findIndex(entry => hasFamily(entry) && entry.size === model.size);
    const firstAvailable = sameSize < 0 ? models.findIndex(hasFamily) : sameSize;
    addModelChoice(familyOptions, family, family === model.family, firstAvailable);
  }
  for (const [size, label] of [['B', 'Base'], ['L', 'Large'], ['H', 'Huge']]) {
    const index = models.findIndex(entry => entry.family === model.family && entry.size === size);
    const available = index >= 0 && models[index].available;
    addModelChoice(sizeOptions, label, size === model.size, available ? index : -1, index >= 0);
  }
}

async function loadAsset(filename) {
  const assetUrl = new URL(`./assets/${filename}`, import.meta.url);
  const response = await fetch(assetUrl);
  if (!response.ok) throw new Error(`CLEVR data returned ${response.status}`);
  return response.json();
}

const cachedModels = new Map();
async function loadModel(model) {
  if (!cachedModels.has(model.file)) cachedModels.set(model.file, await loadAsset(`clevr-chat/${model.file}`));
  return cachedModels.get(model.file);
}

if (container) {
  try {
    const catalog = await loadAsset('clevr-chat/clevr-model-catalog.json');
    const models = catalog.map(entry => ({ ...entry, family: entry.label.slice(0, -2), size: entry.label.at(-1) }));
    const first = models.findIndex(model => model.available);
    if (first < 0) throw new Error('No CLEVR model data available');
    mount(await loadModel(models[first]), models, first, { source: 0, target: 1 });
  } catch (error) {
    console.error(error);
    container.querySelector('.load-note')?.remove();
    const message = document.createElement('p');
    message.className = 'load-note';
    message.textContent = 'The CLEVR replay could not load. The held-out results are below.';
    container.append(message);
  }
}
