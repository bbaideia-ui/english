const STORAGE_KEY = "ingles-com-blocos-custom-v1";
const PROGRESS_KEY = "ingles-com-blocos-progress-v1";
const categorySelect = document.querySelector("#category-select");
const board = document.querySelector("#board");
const promptText = document.querySelector("#exercise-prompt");
const meaningText = document.querySelector("#meaning-text");
const feedbackCard = document.querySelector("#feedback-card");
const feedbackIcon = document.querySelector("#feedback-icon");
const feedbackTitle = document.querySelector("#feedback-title");
const feedbackMessage = document.querySelector("#feedback-message");
const progressLabel = document.querySelector("#progress-label");
const progressFill = document.querySelector("#progress-fill");
const checkButton = document.querySelector("#check-button");
const shuffleButton = document.querySelector("#shuffle-button");
const audioButton = document.querySelector("#audio-button");
const nextButton = document.querySelector("#next-button");
const loadError = document.querySelector("#load-error");
const confettiLayer = document.querySelector("#confetti-layer");
const BOARD_DECORATION_SPACE = 91;
const BLOCK_GAP = 8;

let data;
let currentCategory;
let currentExerciseIndex = 0;
let currentExercise;
let solved = false;
let blockElements = [];
let pointerDrag = null;
let savedProgress = { categoryId: null, indices: {}, solved: {}, positions: {} };

const tilePalette = [
  { bg: "#39d4d6", ink: "#172b5e", edge: "#159fa3" },
  { bg: "#ffd73e", ink: "#4b2751", edge: "#d6aa1b" },
  { bg: "#ff8299", ink: "#48213e", edge: "#d65c75" },
  { bg: "#9a4bdd", ink: "#ffffff", edge: "#6e2ea7" },
  { bg: "#67bdff", ink: "#193d61", edge: "#388dcc" },
  { bg: "#61d99a", ink: "#174b35", edge: "#32ad70" },
  { bg: "#ff9e4b", ink: "#603311", edge: "#d9782b" },
  { bg: "#647bf0", ink: "#ffffff", edge: "#465bc8" },
  { bg: "#f06cad", ink: "#612345", edge: "#c54e8a" },
  { bg: "#b7db58", ink: "#394d17", edge: "#91b43b" },
  { bg: "#bb91f2", ink: "#40235f", edge: "#8d64c7" },
  { bg: "#ff6f5d", ink: "#652419", edge: "#d64d3d" }
];

async function start() {
  try {
    const response = await fetch("content.json", { cache: "no-store" });
    if (!response.ok) throw new Error("Não foi possível carregar content.json.");
    const baseData = await response.json();
    data = mergeData(baseData, readCustomData());
    if (!data.categories?.length) throw new Error("O arquivo JSON não tem categorias.");
    savedProgress = readProgress();
    renderCategories();
    const startCategory = data.categories.some(category => category.id === savedProgress.categoryId)
      ? savedProgress.categoryId
      : data.categories[0].id;
    chooseCategory(startCategory, true);
  } catch (error) {
    loadError.hidden = false;
    loadError.textContent = `${error.message} Abra o app por um servidor (por exemplo, GitHub Pages) para o navegador carregar o JSON.`;
  }
}

function readCustomData() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"); }
  catch { return null; }
}

function readProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "null");
    if (!saved || typeof saved !== "object") return { categoryId: null, indices: {}, solved: {}, positions: {} };
    return {
      categoryId: saved.categoryId || null,
      indices: saved.indices && typeof saved.indices === "object" ? saved.indices : {},
      solved: saved.solved && typeof saved.solved === "object" ? saved.solved : {},
      positions: saved.positions && typeof saved.positions === "object" ? saved.positions : {}
    };
  } catch {
    return { categoryId: null, indices: {}, solved: {}, positions: {} };
  }
}

function mergeData(base, extra) {
  const merged = structuredClone(base);
  if (!extra || !Array.isArray(extra.categories)) return merged;
  for (const addedCategory of extra.categories) {
    if (!addedCategory || typeof addedCategory.id !== "string" || !Array.isArray(addedCategory.exercises)) continue;
    let target = merged.categories.find(category => category.id === addedCategory.id);
    if (!target) {
      target = { ...addedCategory, exercises: [] };
      merged.categories.push(target);
    }
    const known = new Set(target.exercises.map(exercise => exercise.id));
    for (const exercise of addedCategory.exercises) {
      if (exercise?.id && !known.has(exercise.id) && isValidExercise(exercise)) {
        target.exercises.push(exercise);
        known.add(exercise.id);
      }
    }
  }
  return merged;
}

function isValidExercise(exercise) {
  return typeof exercise.prompt === "string" &&
    Array.isArray(exercise.blocks) && exercise.blocks.length > 1 &&
    Array.isArray(exercise.answer) && exercise.answer.length === exercise.blocks.length &&
    exercise.answer.every(word => exercise.blocks.includes(word));
}

function renderCategories() {
  categorySelect.replaceChildren();
  data.categories.forEach(category => {
    const option = document.createElement("option");
    option.value = category.id;
    option.textContent = category.name;
    categorySelect.append(option);
  });
}

function chooseCategory(categoryId, isRestore = false) {
  if (!isRestore) saveProgress();
  currentCategory = data.categories.find(category => category.id === categoryId);
  const savedIndex = Number(savedProgress.indices[categoryId] ?? 0);
  currentExerciseIndex = Number.isInteger(savedIndex) && savedIndex >= 0 && savedIndex < currentCategory.exercises.length ? savedIndex : 0;
  categorySelect.value = categoryId;
  renderExercise();
}

function renderExercise() {
  if (!currentCategory?.exercises?.length) {
    promptText.textContent = "Esta categoria ainda não tem exercícios.";
    meaningText.textContent = "Adicione exercícios ao arquivo JSON para começar.";
    clearWordBlocks();
    board.classList.remove("has-blocks");
    return;
  }
  currentExercise = currentCategory.exercises[currentExerciseIndex];
  if (!isValidExercise(currentExercise)) {
    showFeedback("incorrect", "Exercício incompleto", "Confira os campos blocks e answer deste exercício no JSON.");
    return;
  }
  const key = getExerciseKey();
  solved = Boolean(savedProgress.solved[key]);
  promptText.textContent = `Monte em inglês: “${currentExercise.prompt}”`;
  meaningText.textContent = currentExercise.translation || currentExercise.prompt;
  if (solved) {
    showSolvedState(false);
  } else {
    audioButton.disabled = true;
    nextButton.hidden = true;
    checkButton.disabled = false;
    checkButton.innerHTML = '<span aria-hidden="true">✓</span> Verificar frase';
    showFeedback("neutral", "Monte a frase", "Arraste os blocos na lousa e toque em “Verificar frase”.");
  }
  updateProgress();
  createBlocks(true);
}

function updateProgress() {
  const total = currentCategory.exercises.length;
  progressLabel.textContent = `${currentExerciseIndex + 1} de ${total}`;
  progressFill.style.width = `${((currentExerciseIndex + 1) / total) * 100}%`;
}

function createBlocks(shuffle, restoreSaved = true) {
  const previousOrder = blockElements.length ? getOrderedBlockIndexes() : null;
  clearWordBlocks();
  board.classList.add("has-blocks");
  blockElements = currentExercise.blocks.map((text, index) => {
    const block = document.createElement("div");
    block.className = "word-block";
    const colors = getTileColors(index, currentExercise.blocks.length);
    block.style.setProperty("--tile-bg", colors.bg);
    block.style.setProperty("--tile-ink", colors.ink);
    block.style.setProperty("--tile-edge", colors.edge);
    block.textContent = text;
    block.dataset.word = text;
    block.dataset.index = String(index);
    block.setAttribute("role", "button");
    block.setAttribute("aria-label", `${text}, arraste para organizar`);
    block.tabIndex = 0;
    block.addEventListener("pointerdown", onPointerDown);
    block.addEventListener("keydown", onBlockKeyDown);
    board.append(block);
    return block;
  });
  // Let the browser measure each tile before assigning free positions.
  requestAnimationFrame(() => {
    const savedPositions = restoreSaved ? savedProgress.positions[getExerciseKey()] : null;
    if (Array.isArray(savedPositions) && savedPositions.length === blockElements.length && savedPositions.every(point => Number.isFinite(point.x) && Number.isFinite(point.y))) {
      blockElements.forEach((block, index) => {
        block.style.left = `${clamp(savedPositions[index].x, 3, board.clientWidth - block.offsetWidth - 3)}px`;
        block.style.top = `${clamp(savedPositions[index].y, 3, getBlockPlayHeight() - block.offsetHeight - 3)}px`;
      });
      if (hasBlockOverlaps()) positionBlocks(false, null, getOrderedBlockIndexes());
    } else {
      positionBlocks(shuffle, previousOrder);
    }
    if (solved) blockElements.forEach(element => {
      element.style.cursor = "default";
      element.setAttribute("aria-label", element.dataset.word);
    });
    saveProgress();
  });
}

function positionBlocks(shuffle, previousOrder = null, requestedOrder = null) {
  const w = board.clientWidth;
  const order = requestedOrder ? [...requestedOrder] : blockElements.map((_, index) => index);
  if (shuffle) {
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    if (previousOrder && order.length === previousOrder.length && order.every((index, place) => index === previousOrder[place])) {
      order.push(order.shift());
    }
    if (sameWords(order.map(i => currentExercise.blocks[i]), currentExercise.answer)) order.reverse();
  }
  const maxLineWidth = w - 20;
  const lines = [];
  let line = [];
  let lineWidth = 0;
  for (const blockIndex of order) {
    const blockWidth = blockElements[blockIndex].offsetWidth;
    const nextWidth = line.length ? lineWidth + 9 + blockWidth : blockWidth;
    if (line.length && nextWidth > maxLineWidth) {
      lines.push(line);
      line = [];
      lineWidth = 0;
    }
    line.push(blockIndex);
    lineWidth += (line.length > 1 ? 9 : 0) + blockWidth;
  }
  if (line.length) lines.push(line);

  const tallestBlock = Math.max(...blockElements.map(block => block.offsetHeight));
  const rowGap = BLOCK_GAP;
  const requiredBoardHeight = BOARD_DECORATION_SPACE + 12 + lines.length * tallestBlock + Math.max(0, lines.length - 1) * rowGap;
  if (!board.dataset.baseHeight) board.dataset.baseHeight = String(board.clientHeight);
  const baseHeight = Number(board.dataset.baseHeight) || board.clientHeight;
  board.style.height = `${Math.max(baseHeight, requiredBoardHeight)}px`;
  const h = getBlockPlayHeight();
  const contentHeight = lines.length * tallestBlock + Math.max(0, lines.length - 1) * rowGap;
  const firstRowTop = Math.max(4, (h - contentHeight) / 2);
  lines.forEach((lineBlocks, row) => {
    const measured = lineBlocks.map(index => blockElements[index].offsetWidth);
    const totalWidth = measured.reduce((sum, value) => sum + value, 0) + (lineBlocks.length - 1) * 9;
    const leftStart = Math.max(8, (w - totalWidth) / 2);
    const rowTop = firstRowTop + row * (tallestBlock + rowGap);
    let left = leftStart;
    lineBlocks.forEach(blockIndex => {
      const block = blockElements[blockIndex];
      block.style.left = `${Math.max(4, Math.min(w - block.offsetWidth - 4, left))}px`;
      block.style.top = `${Math.max(4, Math.min(h - block.offsetHeight - 4, rowTop + (tallestBlock - block.offsetHeight) / 2))}px`;
      left += block.offsetWidth + 9;
    });
  });
}

function onPointerDown(event) {
  if (solved || event.button > 0) return;
  const element = event.currentTarget;
  const boardRect = board.getBoundingClientRect();
  const rect = element.getBoundingClientRect();
  pointerDrag = {
    element,
    pointerId: event.pointerId,
    offsetX: event.clientX - rect.left,
    offsetY: event.clientY - rect.top,
    boardRect
  };
  element.classList.add("dragging");
  element.setPointerCapture(event.pointerId);
  element.addEventListener("pointermove", onPointerMove);
  element.addEventListener("pointerup", onPointerUp, { once: true });
  element.addEventListener("pointercancel", onPointerUp, { once: true });
  event.preventDefault();
}

function onPointerMove(event) {
  if (!pointerDrag || event.pointerId !== pointerDrag.pointerId) return;
  const { element, offsetX, offsetY, boardRect } = pointerDrag;
  const x = event.clientX - boardRect.left - offsetX;
  const y = event.clientY - boardRect.top - offsetY;
  element.style.left = `${clamp(x, 3, board.clientWidth - element.offsetWidth - 3)}px`;
  element.style.top = `${clamp(y, 3, getBlockPlayHeight() - element.offsetHeight - 3)}px`;
}

function onPointerUp(event) {
  const element = event.currentTarget;
  element.classList.remove("dragging");
  element.removeEventListener("pointermove", onPointerMove);
  settleDraggedBlock(element);
  pointerDrag = null;
  saveProgress();
}

function settleDraggedBlock(element) {
  const index = Number(element.dataset.index);
  const x = parseFloat(element.style.left) || 0;
  const y = parseFloat(element.style.top) || 0;
  const center = { x: x + element.offsetWidth / 2, y: y + element.offsetHeight / 2 };
  let nearest = null;
  let nearestDistance = Infinity;

  blockElements.forEach(other => {
    if (other === element) return;
    const otherX = parseFloat(other.style.left) || 0;
    const otherY = parseFloat(other.style.top) || 0;
    const otherCenter = { x: otherX + other.offsetWidth / 2, y: otherY + other.offsetHeight / 2 };
    const distance = Math.hypot(center.x - otherCenter.x, center.y - otherCenter.y);
    if (distance < nearestDistance) {
      nearest = { element: other, center: otherCenter };
      nearestDistance = distance;
    }
  });

  const snapDistance = nearest
    ? Math.min(128, Math.max(62, (element.offsetWidth + nearest.element.offsetWidth) / 2 + 18))
    : 0;
  if (nearest && nearestDistance <= snapDistance) {
    const anchorIndex = Number(nearest.element.dataset.index);
    const order = getOrderedBlockIndexes().filter(blockIndex => blockIndex !== index);
    const anchorPosition = order.indexOf(anchorIndex);
    const dx = center.x - nearest.center.x;
    const dy = center.y - nearest.center.y;
    const insertBefore = Math.abs(dx) >= Math.abs(dy) ? dx < 0 : dy < 0;
    order.splice(anchorPosition + (insertBefore ? 0 : 1), 0, index);
    positionBlocks(false, null, order);
    return;
  }

  const free = findNearestFreePosition(element, x, y);
  element.style.left = `${free.x}px`;
  element.style.top = `${free.y}px`;
}

function hasBlockOverlaps() {
  return blockElements.some((block, index) => blockElements.slice(index + 1).some(other => blocksOverlap(block, other)));
}

function blocksOverlap(first, second) {
  const gap = BLOCK_GAP;
  const a = { x: parseFloat(first.style.left) || 0, y: parseFloat(first.style.top) || 0, w: first.offsetWidth, h: first.offsetHeight };
  const b = { x: parseFloat(second.style.left) || 0, y: parseFloat(second.style.top) || 0, w: second.offsetWidth, h: second.offsetHeight };
  return a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y;
}

function findNearestFreePosition(element, desiredX, desiredY) {
  const maxX = Math.max(3, board.clientWidth - element.offsetWidth - 3);
  const maxY = Math.max(3, getBlockPlayHeight() - element.offsetHeight - 3);
  const step = 8;
  const candidates = [];
  for (let y = 3; y <= maxY; y += step) {
    for (let x = 3; x <= maxX; x += step) {
      candidates.push({ x, y, distance: (x - desiredX) ** 2 + (y - desiredY) ** 2 });
    }
  }
  candidates.sort((a, b) => a.distance - b.distance);
  const free = candidates.find(point => {
    element.style.left = `${point.x}px`;
    element.style.top = `${point.y}px`;
    return blockElements.every(other => other === element || !blocksOverlap(element, other));
  });
  return free || { x: parseFloat(element.style.left) || 3, y: parseFloat(element.style.top) || 3 };
}

function onBlockKeyDown(event) {
  if (solved) return;
  const element = event.currentTarget;
  const step = event.shiftKey ? 24 : 12;
  const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
  if (!moves[event.key]) return;
  event.preventDefault();
  const [dx, dy] = moves[event.key];
  element.style.left = `${clamp(parseFloat(element.style.left) + dx, 3, board.clientWidth - element.offsetWidth - 3)}px`;
  element.style.top = `${clamp(parseFloat(element.style.top) + dy, 3, getBlockPlayHeight() - element.offsetHeight - 3)}px`;
  const free = findNearestFreePosition(element, parseFloat(element.style.left), parseFloat(element.style.top));
  element.style.left = `${free.x}px`;
  element.style.top = `${free.y}px`;
  saveProgress();
}

function getOrderedWords() {
  const nodes = blockElements.map(element => ({
    word: element.dataset.word,
    x: parseFloat(element.style.left),
    y: parseFloat(element.style.top),
    height: element.offsetHeight
  })).sort((a, b) => a.y - b.y || a.x - b.x);
  const rows = [];
  for (const node of nodes) {
    let row = rows.find(candidate => Math.abs(candidate.center - (node.y + node.height / 2)) < 42);
    if (!row) {
      row = { center: node.y + node.height / 2, nodes: [] };
      rows.push(row);
    }
    row.nodes.push(node);
    row.center = row.nodes.reduce((sum, item) => sum + item.y + item.height / 2, 0) / row.nodes.length;
  }
  return rows.sort((a, b) => a.center - b.center).flatMap(row => row.nodes.sort((a, b) => a.x - b.x).map(item => item.word));
}

function getOrderedBlockIndexes() {
  const nodes = blockElements.map((element, index) => ({
    index,
    x: parseFloat(element.style.left) || 0,
    y: parseFloat(element.style.top) || 0,
    height: element.offsetHeight
  })).sort((a, b) => a.y - b.y || a.x - b.x);
  const rows = [];
  for (const node of nodes) {
    let row = rows.find(candidate => Math.abs(candidate.center - (node.y + node.height / 2)) < 42);
    if (!row) {
      row = { center: node.y + node.height / 2, nodes: [] };
      rows.push(row);
    }
    row.nodes.push(node);
    row.center = row.nodes.reduce((sum, item) => sum + item.y + item.height / 2, 0) / row.nodes.length;
  }
  return rows.sort((a, b) => a.center - b.center).flatMap(row => row.nodes.sort((a, b) => a.x - b.x).map(item => item.index));
}

function checkAnswer() {
  if (!currentExercise || solved) return;
  const attempt = getOrderedWords();
  if (sameWords(attempt, currentExercise.answer)) {
    solved = true;
    showSolvedState(true);
    saveProgress();
    launchConfetti();
  } else {
    const mismatch = attempt.findIndex((word, index) => word !== currentExercise.answer[index]);
    const expected = currentExercise.answer[mismatch] || "Confira a ordem dos blocos";
    const misplaced = attempt[mismatch] || "";
    showFeedback("incorrect", "Quase! Vamos ajustar.", `Na posição ${mismatch + 1}, deveria estar “${expected}”${misplaced ? `, não “${misplaced}”` : ""}. ${currentExercise.explanation || currentExercise.rule || "Reorganize os blocos e tente novamente."}`);
    audioButton.disabled = true;
    nextButton.hidden = true;
  }
}

function showFeedback(kind, title, message) {
  feedbackCard.className = `feedback-card ${kind}`;
  feedbackIcon.textContent = kind === "correct" ? "✓" : kind === "incorrect" ? "!" : "✦";
  feedbackTitle.textContent = title;
  feedbackMessage.textContent = message;
}

function showSolvedState(celebrate) {
  showFeedback("correct", "Correto! Muito bem!", currentExercise.rule || "A frase está na ordem correta.");
  audioButton.disabled = false;
  nextButton.hidden = false;
  checkButton.disabled = true;
  checkButton.innerHTML = '<span aria-hidden="true">✓</span> Frase correta';
  blockElements.forEach(element => {
    element.style.cursor = "default";
    element.setAttribute("aria-label", element.dataset.word);
  });
  if (celebrate) launchConfetti();
}

function getExerciseKey() {
  return currentCategory && currentExercise ? `${currentCategory.id}:${currentExercise.id}` : "";
}

function saveProgress() {
  if (!currentCategory || !currentExercise) return;
  const key = getExerciseKey();
  savedProgress.categoryId = currentCategory.id;
  savedProgress.indices[currentCategory.id] = currentExerciseIndex;
  savedProgress.solved[key] = solved;
  if (blockElements.length) {
    const points = blockElements.map(element => ({
      x: parseFloat(element.style.left),
      y: parseFloat(element.style.top)
    }));
    if (points.every(point => Number.isFinite(point.x) && Number.isFinite(point.y))) {
      savedProgress.positions[key] = points;
    }
  }
  try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(savedProgress)); }
  catch { /* Progress saving is best-effort when browser storage is unavailable. */ }
}

function speakSentence() {
  if (!solved || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(currentExercise.answer.join(" "));
  utterance.lang = "en-US";
  utterance.rate = 0.88;
  window.speechSynthesis.speak(utterance);
}

function launchConfetti() {
  confettiLayer.replaceChildren();
  const colors = ["#ff2388", "#ffce25", "#36c9d2", "#8b43d3", "#36bf54", "#ff7d55"];
  const count = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 12 : 48;
  for (let i = 0; i < count; i++) {
    const piece = document.createElement("i");
    piece.className = "confetti-piece";
    const angle = (Math.PI * 2 * i) / count + Math.random() * .25;
    const distance = 90 + Math.random() * 230;
    piece.style.setProperty("--dx", `${Math.cos(angle) * distance}px`);
    piece.style.setProperty("--dy", `${Math.sin(angle) * distance - 100}px`);
    piece.style.setProperty("--rot", `${Math.random() * 900 - 450}deg`);
    piece.style.setProperty("--w", `${6 + Math.random() * 7}px`);
    piece.style.setProperty("--h", `${8 + Math.random() * 10}px`);
    piece.style.setProperty("--c", colors[i % colors.length]);
    piece.style.setProperty("--duration", `${1.2 + Math.random() * .65}s`);
    confettiLayer.append(piece);
  }
  window.setTimeout(() => confettiLayer.replaceChildren(), 2200);
}

function nextExercise() {
  if (!solved) return;
  saveProgress();
  if (currentExerciseIndex + 1 < currentCategory.exercises.length) currentExerciseIndex++;
  else currentExerciseIndex = 0;
  renderExercise();
  document.querySelector(".board-section").scrollIntoView({ behavior: "smooth", block: "start" });
}

function reshuffle() {
  solved = false;
  delete savedProgress.solved[getExerciseKey()];
  delete savedProgress.positions[getExerciseKey()];
  audioButton.disabled = true;
  nextButton.hidden = true;
  checkButton.disabled = false;
  checkButton.innerHTML = '<span aria-hidden="true">✓</span> Verificar frase';
  createBlocks(true, false);
  showFeedback("neutral", "Blocos reorganizados", "Arraste cada bloco para montar a frase.");
}

function sameWords(a, b) { return a.length === b.length && a.every((word, index) => word === b[index]); }
function clamp(value, min, max) { return Math.min(Math.max(value, min), Math.max(min, max)); }
function getBlockPlayHeight() { return Math.max(60, board.clientHeight - BOARD_DECORATION_SPACE); }

function clearWordBlocks() {
  board.querySelectorAll(".word-block").forEach(block => block.remove());
  blockElements = [];
}

function getTileColors(index, count) {
  if (count <= tilePalette.length) return tilePalette[index];
  const hue = (192 + (index * 360 / count)) % 360;
  return {
    bg: `hsl(${hue} 84% 73%)`,
    ink: "#38204f",
    edge: `hsl(${hue} 62% 54%)`
  };
}

categorySelect.addEventListener("change", () => chooseCategory(categorySelect.value));
checkButton.addEventListener("click", checkAnswer);
shuffleButton.addEventListener("click", reshuffle);
audioButton.addEventListener("click", speakSentence);
nextButton.addEventListener("click", nextExercise);
start();
