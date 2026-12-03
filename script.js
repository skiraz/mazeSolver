"use strict";

const canvas = document.getElementById("maze");
const context = canvas.getContext("2d");
const columnsInput = document.getElementById("columns");
const rowsInput = document.getElementById("rows");
const speedInput = document.getElementById("speed");
const generateButton = document.getElementById("generate");
const solveButton = document.getElementById("solve");
const algorithmTabs = Array.from(document.querySelectorAll(".algorithm-tab"));
const algorithmNote = document.getElementById("algorithm-note-text");
const statusElement = document.querySelector(".status");
const statusText = document.getElementById("status-text");
const detailText = document.getElementById("detail-text");

const DIRECTIONS = [
  { dx: 0, dy: -1, wall: 0, opposite: 2 },
  { dx: 1, dy: 0, wall: 1, opposite: 3 },
  { dx: 0, dy: 1, wall: 2, opposite: 0 },
  { dx: -1, dy: 0, wall: 3, opposite: 1 }
];

let maze = [];
let visitedCells = new Set();
let solutionCells = new Set();
let solverResults = { bfs: null, astar: null };
let isBusy = false;
let runNumber = 0;
let selectedAlgorithm = "astar";
let currentColumns = Number(columnsInput.value);
let currentRows = Number(rowsInput.value);

function cellIndex(x, y) {
  return y * currentColumns + x;
}

function setStatus(message, busy) {
  statusText.textContent = message;
  statusElement.classList.toggle("busy", busy);
}

function updateSlider(input, output) {
  const min = Number(input.min);
  const max = Number(input.max);
  const percent = ((Number(input.value) - min) / (max - min)) * 100;
  input.style.background = `linear-gradient(to right, var(--green) 0%, var(--green) ${percent}%, #394351 ${percent}%, #394351 100%)`;
  output.value = input.value;
}

function drawMaze(activeCell = -1) {
  if (!maze.length) return;

  const cellSize = 24;
  canvas.width = currentColumns * cellSize;
  canvas.height = currentRows * cellSize;
  context.fillStyle = "#141c27";
  context.fillRect(0, 0, canvas.width, canvas.height);

  for (let y = 0; y < currentRows; y += 1) {
    for (let x = 0; x < currentColumns; x += 1) {
      const index = cellIndex(x, y);
      const left = x * cellSize;
      const top = y * cellSize;

      if (visitedCells.has(index)) {
        context.fillStyle = "rgba(120, 157, 89, 0.18)";
        context.fillRect(left, top, cellSize, cellSize);
      }
      if (solutionCells.has(index)) {
        context.fillStyle = "rgba(75, 201, 185, 0.82)";
        context.fillRect(left + 3, top + 3, cellSize - 6, cellSize - 6);
      }
    }
  }

  context.strokeStyle = "#748092";
  context.lineWidth = 2;
  context.lineCap = "square";
  context.beginPath();
  for (let y = 0; y < currentRows; y += 1) {
    for (let x = 0; x < currentColumns; x += 1) {
      const walls = maze[cellIndex(x, y)].walls;
      const left = x * cellSize;
      const top = y * cellSize;
      if (walls[0]) {
        context.moveTo(left, top);
        context.lineTo(left + cellSize, top);
      }
      if (walls[1]) {
        context.moveTo(left + cellSize, top);
        context.lineTo(left + cellSize, top + cellSize);
      }
      if (walls[2]) {
        context.moveTo(left, top + cellSize);
        context.lineTo(left + cellSize, top + cellSize);
      }
      if (walls[3]) {
        context.moveTo(left, top);
        context.lineTo(left, top + cellSize);
      }
    }
  }
  context.stroke();

  if (activeCell >= 0) {
    const activeX = activeCell % currentColumns;
    const activeY = Math.floor(activeCell / currentColumns);
    context.fillStyle = "#f4ce79";
    context.beginPath();
    context.arc(
      activeX * cellSize + cellSize / 2,
      activeY * cellSize + cellSize / 2,
      cellSize * 0.19,
      0,
      Math.PI * 2
    );
    context.fill();
  }

  drawMarker(0, 0, "#b6f36b", "S", cellSize);
  drawMarker(currentColumns - 1, currentRows - 1, "#ff847b", "F", cellSize);
}

function drawMarker(x, y, color, label, cellSize) {
  const centerX = x * cellSize + cellSize / 2;
  const centerY = y * cellSize + cellSize / 2;
  context.fillStyle = color;
  context.beginPath();
  context.arc(centerX, centerY, cellSize * 0.29, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#172012";
  context.font = "bold 11px sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(label, centerX, centerY + 0.5);
}

function wait(milliseconds) {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

function delayForAnimation() {
  return Number(speedInput.value);
}

function setControlsDisabled(disabled) {
  isBusy = disabled;
  generateButton.disabled = disabled;
  solveButton.disabled = disabled || maze.length === 0;
  columnsInput.disabled = disabled;
  rowsInput.disabled = disabled;
  speedInput.disabled = disabled;
  algorithmTabs.forEach((tab) => {
    tab.disabled = disabled;
  });
}

function selectAlgorithm(algorithm) {
  selectedAlgorithm = algorithm;
  algorithmTabs.forEach((tab) => {
    const isSelected = tab.dataset.algorithm === algorithm;
    tab.classList.toggle("active", isSelected);
    tab.setAttribute("aria-selected", String(isSelected));
    tab.tabIndex = isSelected ? 0 : -1;
  });
  algorithmNote.textContent = algorithm === "astar"
    ? "A* uses Manhattan distance to find a shortest route. Both solver options find shortest paths."
    : "BFS explores evenly in every direction and guarantees a shortest route.";
}

async function generateMaze() {
  if (isBusy) return;
  setControlsDisabled(true);
  const thisRun = ++runNumber;
  currentColumns = Number(columnsInput.value);
  currentRows = Number(rowsInput.value);
  document.getElementById("maze-size").textContent = `${currentColumns} × ${currentRows}`;
  document.getElementById("columns-value").value = currentColumns;
  document.getElementById("rows-value").value = currentRows;

  maze = Array.from({ length: currentColumns * currentRows }, () => ({
    walls: [true, true, true, true],
    visited: false
  }));
  visitedCells = new Set();
  solutionCells = new Set();
  solverResults = { bfs: null, astar: null };
  renderComparison();
  setStatus("Carving your maze…", true);
  detailText.textContent = "Depth-first search is exploring";

  const stack = [0];
  maze[0].visited = true;
  visitedCells.add(0);
  drawMaze(0);

  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const x = current % currentColumns;
    const y = Math.floor(current / currentColumns);
    const options = DIRECTIONS
      .map((direction) => ({
        direction,
        x: x + direction.dx,
        y: y + direction.dy
      }))
      .filter(({ x: nextX, y: nextY }) =>
        nextX >= 0 &&
        nextX < currentColumns &&
        nextY >= 0 &&
        nextY < currentRows &&
        !maze[cellIndex(nextX, nextY)].visited
      );

    if (options.length === 0) {
      stack.pop();
    } else {
      const choice = options[Math.floor(Math.random() * options.length)];
      const next = cellIndex(choice.x, choice.y);
      maze[current].walls[choice.direction.wall] = false;
      maze[next].walls[choice.direction.opposite] = false;
      maze[next].visited = true;
      visitedCells.add(next);
      stack.push(next);
    }

    if (stack.length % 3 === 0 || stack.length === 0) {
      drawMaze(stack.length ? stack[stack.length - 1] : -1);
      await wait(delayForAnimation());
      if (thisRun !== runNumber) return;
    }
  }

  visitedCells.clear();
  drawMaze();
  setStatus("Ready to explore", false);
  detailText.textContent = `${currentColumns * currentRows} cells · perfect maze`;
  setControlsDisabled(false);
}

async function solveMaze() {
  if (isBusy || maze.length === 0) return;
  setControlsDisabled(true);
  const thisRun = ++runNumber;
  visitedCells = new Set();
  solutionCells = new Set();
  const isAStar = selectedAlgorithm === "astar";
  setStatus(isAStar ? "A* is finding a route…" : "BFS is searching…", true);
  detailText.textContent = isAStar ? "A* is exploring promising cells" : "Breadth-first search is scanning";

  const start = 0;
  const finish = maze.length - 1;
  const previous = new Array(maze.length).fill(-1);
  const costs = new Array(maze.length).fill(Infinity);
  const searchVisited = new Set();
  const exploredOrder = [];
  costs[start] = 0;
  const searchStartedAt = performance.now();

  if (isAStar) {
    const frontier = new MinPriorityQueue();
    frontier.push({ index: start, cost: 0, priority: manhattanDistance(start, finish) });

    while (frontier.size > 0) {
      const currentEntry = frontier.pop();
      const current = currentEntry.index;
      if (searchVisited.has(current) || currentEntry.cost !== costs[current]) continue;
      searchVisited.add(current);
      exploredOrder.push(current);
      if (current === finish) break;

      for (const direction of DIRECTIONS) {
        if (maze[current].walls[direction.wall]) continue;
        const x = current % currentColumns;
        const y = Math.floor(current / currentColumns);
        const nextX = x + direction.dx;
        const nextY = y + direction.dy;
        if (nextX < 0 || nextX >= currentColumns || nextY < 0 || nextY >= currentRows) continue;
        const next = cellIndex(nextX, nextY);
        if (searchVisited.has(next)) continue;
        const nextCost = costs[current] + 1;
        if (nextCost >= costs[next]) continue;
        costs[next] = nextCost;
        previous[next] = current;
        frontier.push({
          index: next,
          cost: nextCost,
          priority: nextCost + manhattanDistance(next, finish)
        });
      }
    }
  } else {
    const queue = [start];
    let head = 0;
    searchVisited.add(start);

    while (head < queue.length) {
      const current = queue[head];
      head += 1;
      exploredOrder.push(current);
      if (current === finish) break;

      const x = current % currentColumns;
      const y = Math.floor(current / currentColumns);
      for (const direction of DIRECTIONS) {
        if (maze[current].walls[direction.wall]) continue;
        const nextX = x + direction.dx;
        const nextY = y + direction.dy;
        if (nextX < 0 || nextX >= currentColumns || nextY < 0 || nextY >= currentRows) continue;
        const next = cellIndex(nextX, nextY);
        if (searchVisited.has(next)) continue;
        searchVisited.add(next);
        previous[next] = current;
        queue.push(next);
      }
    }
  }

  const searchTime = performance.now() - searchStartedAt;
  const path = [];
  for (let cell = finish; cell !== -1; cell = previous[cell]) {
    path.push(cell);
    if (cell === start) break;
  }

  if (path[path.length - 1] !== start) {
    setStatus("No route found", false);
    detailText.textContent = `${exploredOrder.length} cells explored`;
    setControlsDisabled(false);
    return;
  }

  const route = path.reverse();
  const result = {
    searchTime,
    distance: route.length - 1,
    visited: exploredOrder.length
  };
  solverResults[selectedAlgorithm] = result;
  renderComparison();

  visitedCells.clear();
  solutionCells.clear();
  for (let index = 0; index < exploredOrder.length; index += 3) {
    const batch = exploredOrder.slice(index, index + 3);
    batch.forEach((cell) => visitedCells.add(cell));
    drawMaze(batch[batch.length - 1]);
    await wait(delayForAnimation());
    if (thisRun !== runNumber) return;
  }

  visitedCells.clear();
  for (let index = 0; index < route.length; index += 1) {
    solutionCells.add(route[index]);
    drawMaze(route[index]);
    await wait(delayForAnimation());
    if (thisRun !== runNumber) return;
  }

  setStatus("Exit found!", false);
  detailText.textContent = `${route.length - 1} steps · ${exploredOrder.length} cells · ${formatSearchTime(searchTime)}`;
  setControlsDisabled(false);
}

function formatSearchTime(milliseconds) {
  return milliseconds < 0.01 ? "<0.01 ms" : `${milliseconds.toFixed(2)} ms`;
}

function renderComparison() {
  ["astar", "bfs"].forEach((algorithm) => {
    const result = solverResults[algorithm];
    document.getElementById(`${algorithm}-time`).textContent = result ? formatSearchTime(result.searchTime) : "—";
    document.getElementById(`${algorithm}-distance`).textContent = result ? `${result.distance} moves` : "—";
    document.getElementById(`${algorithm}-visited`).textContent = result ? String(result.visited) : "—";
  });
}

function manhattanDistance(first, second) {
  const firstX = first % currentColumns;
  const firstY = Math.floor(first / currentColumns);
  const secondX = second % currentColumns;
  const secondY = Math.floor(second / currentColumns);
  return Math.abs(firstX - secondX) + Math.abs(firstY - secondY);
}

class MinPriorityQueue {
  constructor() {
    this.items = [];
  }

  get size() {
    return this.items.length;
  }

  push(item) {
    this.items.push(item);
    let index = this.items.length - 1;
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      if (this.items[parent].priority <= this.items[index].priority) break;
      [this.items[parent], this.items[index]] = [this.items[index], this.items[parent]];
      index = parent;
    }
  }

  pop() {
    const first = this.items[0];
    const last = this.items.pop();
    if (this.items.length > 0) {
      this.items[0] = last;
      let index = 0;
      while (true) {
        const left = index * 2 + 1;
        const right = left + 1;
        let smallest = index;
        if (left < this.items.length && this.items[left].priority < this.items[smallest].priority) {
          smallest = left;
        }
        if (right < this.items.length && this.items[right].priority < this.items[smallest].priority) {
          smallest = right;
        }
        if (smallest === index) break;
        [this.items[index], this.items[smallest]] = [this.items[smallest], this.items[index]];
        index = smallest;
      }
    }
    return first;
  }
}

columnsInput.addEventListener("input", () => {
  updateSlider(columnsInput, document.getElementById("columns-value"));
});
rowsInput.addEventListener("input", () => {
  updateSlider(rowsInput, document.getElementById("rows-value"));
});
generateButton.addEventListener("click", generateMaze);
solveButton.addEventListener("click", solveMaze);
algorithmTabs.forEach((tab, index) => {
  tab.addEventListener("click", () => selectAlgorithm(tab.dataset.algorithm));
  tab.addEventListener("keydown", (event) => {
    let nextIndex = index;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % algorithmTabs.length;
    else if (event.key === "ArrowLeft") nextIndex = (index - 1 + algorithmTabs.length) % algorithmTabs.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = algorithmTabs.length - 1;
    else return;
    event.preventDefault();
    const nextTab = algorithmTabs[nextIndex];
    selectAlgorithm(nextTab.dataset.algorithm);
    nextTab.focus();
  });
});

updateSlider(columnsInput, document.getElementById("columns-value"));
updateSlider(rowsInput, document.getElementById("rows-value"));
generateMaze();
