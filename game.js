(function () {
  const SIZE = 5;
  const SOURCE = 0;
  const CORE = SIZE * SIZE - 1;
  const DIRS = ["N", "E", "S", "W"];
  const DELTA = { N: -SIZE, E: 1, S: SIZE, W: -1 };
  const OPP = { N: "S", E: "W", S: "N", W: "E" };

  const BASE_LEVELS = [
    { moves: 26, unstable: [7], seed: 3 },
    { moves: 22, unstable: [6, 13], seed: 7 },
    { moves: 20, unstable: [8, 12, 16], seed: 11 }
  ];

  function rng(seed) {
    let x = seed >>> 0;
    return () => {
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      return (x >>> 0) / 4294967295;
    };
  }

  function makeTile(kind, rotation, unstable) {
    return {
      kind,
      rotation,
      unstable,
      powered: false
    };
  }

  function rotateDirs(base, rotation) {
    return base.map((d) => DIRS[(DIRS.indexOf(d) + rotation) % 4]);
  }

  const SHAPES = {
    line: ["N", "S"],
    corner: ["N", "E"],
    tee: ["N", "E", "W"],
    cross: ["N", "E", "S", "W"],
    end: ["N"]
  };

  function openings(tile) {
    return rotateDirs(SHAPES[tile.kind], tile.rotation);
  }

  function canStep(index, dir) {
    const row = Math.floor(index / SIZE);
    const col = index % SIZE;
    if (dir === "N") return row > 0;
    if (dir === "S") return row < SIZE - 1;
    if (dir === "W") return col > 0;
    return col < SIZE - 1;
  }

  function generateStage(levelNo) {
    const info = BASE_LEVELS[(levelNo - 1) % BASE_LEVELS.length];
    const random = rng(info.seed + levelNo * 31);
    const kinds = ["line", "corner", "tee"];
    const board = [];

    for (let i = 0; i < SIZE * SIZE; i++) {
      const kind = i === SOURCE || i === CORE ? "end" : kinds[Math.floor(random() * kinds.length)];
      board.push(makeTile(kind, Math.floor(random() * 4), info.unstable.includes(i)));
    }

    board[SOURCE].rotation = 1;
    board[CORE].rotation = 3;

    carveGuaranteedPath(board, random);

    return {
      levelNo,
      movesLeft: info.moves,
      board,
      unstableBudget: 1,
      status: "playing",
      power: 0,
      message: ""
    };
  }

  function carveGuaranteedPath(board, random) {
    const path = [0, 1, 2, 7, 12, 17, 22, 23, 24];

    for (let i = 0; i < path.length; i++) {
      const idx = path[i];
      const prev = path[i - 1];
      const next = path[i + 1];
      const dirs = [];

      if (prev !== undefined) dirs.push(directionFromTo(idx, prev));
      if (next !== undefined) dirs.push(directionFromTo(idx, next));

      if (idx === SOURCE) {
        board[idx].kind = "end";
      } else if (idx === CORE) {
        board[idx].kind = "end";
      } else if (dirs.length === 2) {
        const set = new Set(dirs);
        if ((set.has("N") && set.has("S")) || (set.has("E") && set.has("W"))) board[idx].kind = "line";
        else board[idx].kind = "corner";
      }

      const base = SHAPES[board[idx].kind];
      for (let rot = 0; rot < 4; rot++) {
        const r = rotateDirs(base, rot);
        if (dirs.every((d) => r.includes(d))) {
          board[idx].rotation = rot;
          break;
        }
      }

      if (idx !== SOURCE && idx !== CORE) {
        board[idx].rotation = (board[idx].rotation + 1 + Math.floor(random() * 2)) % 4;
      }
    }
  }

  function directionFromTo(from, to) {
    const d = to - from;
    if (d === -SIZE) return "N";
    if (d === SIZE) return "S";
    if (d === 1) return "E";
    return "W";
  }

  function flood(state) {
    state.board.forEach((t) => {
      t.powered = false;
    });

    const visited = new Set([SOURCE]);
    const queue = [SOURCE];
    let unstableHits = 0;

    while (queue.length > 0) {
      const current = queue.shift();
      const tile = state.board[current];
      tile.powered = true;
      if (tile.unstable) unstableHits++;

      for (const dir of openings(tile)) {
        if (!canStep(current, dir)) continue;
        const next = current + DELTA[dir];
        const nextTile = state.board[next];
        if (!openings(nextTile).includes(OPP[dir])) continue;
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }

    state.power = visited.size;
    if (unstableHits > state.unstableBudget) {
      state.status = "lose";
      state.message = "ショート発生: 不安定タイルを同時に通しすぎた。";
      return;
    }

    if (visited.has(CORE)) {
      state.status = "win";
      state.message = "Core synchronized. Stage clear!";
      return;
    }

    if (state.movesLeft <= 0) {
      state.status = "lose";
      state.message = "手数切れ: 回路が完成しなかった。";
      return;
    }

    state.status = "playing";
    state.message = "";
  }

  function rotateTile(state, index) {
    if (state.status !== "playing") return;
    if (index === SOURCE || index === CORE) return;

    state.board[index].rotation = (state.board[index].rotation + 1) % 4;
    state.movesLeft -= 1;
    flood(state);
  }

  const STORE_KEY = "pulse_weave_save_v1";

  function save(state) {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
  }

  function load() {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return null;
    try {
      const obj = JSON.parse(raw);
      if (!obj || !Array.isArray(obj.board)) return null;
      return obj;
    } catch {
      return null;
    }
  }

  function clearSave() {
    localStorage.removeItem(STORE_KEY);
  }

  function makeRenderer(stateRef) {
    const boardEl = document.getElementById("board");
    const msgEl = document.getElementById("message");
    const stageEl = document.getElementById("stage");
    const movesEl = document.getElementById("moves");
    const powerEl = document.getElementById("power");
    const nextBtn = document.getElementById("nextBtn");
    const restartBtn = document.getElementById("restartBtn");

    function drawLines(tileEl, tile) {
      tileEl.innerHTML = "";
      const dirs = openings(tile);
      const center = document.createElement("span");
      center.className = "center";
      center.style.width = "14px";
      center.style.height = "14px";
      center.style.left = "50%";
      center.style.top = "50%";
      center.style.transform = "translate(-50%, -50%)";
      tileEl.appendChild(center);

      dirs.forEach((d) => {
        const line = document.createElement("span");
        line.className = "wire";
        line.style.position = "absolute";
        line.style.background = tile.powered ? "#f8fafc" : "#9ca3af";

        if (d === "N" || d === "S") {
          line.style.width = "8px";
          line.style.height = "28px";
          line.style.left = "50%";
          line.style.transform = "translateX(-50%)";
          line.style.top = d === "N" ? "0" : "36px";
        } else {
          line.style.height = "8px";
          line.style.width = "28px";
          line.style.top = "50%";
          line.style.transform = "translateY(-50%)";
          line.style.left = d === "W" ? "0" : "36px";
        }
        tileEl.appendChild(line);
      });
    }

    function render() {
      const state = stateRef.value;
      boardEl.innerHTML = "";
      state.board.forEach((tile, idx) => {
        const div = document.createElement("button");
        div.className = "tile";
        if (tile.powered) div.classList.add("powered");
        if (tile.unstable) div.classList.add("unstable");
        if (idx === SOURCE) div.classList.add("source");
        if (idx === CORE) div.classList.add("core");
        div.type = "button";

        drawLines(div, tile);

        div.addEventListener("click", () => {
          rotateTile(state, idx);
          if (state.status === "playing") save(state);
          else if (state.status === "lose") clearSave();
          render();
        });
        boardEl.appendChild(div);
      });

      stageEl.textContent = String(state.levelNo);
      movesEl.textContent = String(state.movesLeft);
      powerEl.textContent = String(state.power);
      msgEl.textContent = state.message || "";
      msgEl.className = "message";
      if (state.status === "win") msgEl.classList.add("win");
      if (state.status === "lose") msgEl.classList.add("lose");

      nextBtn.hidden = state.status !== "win";
      restartBtn.hidden = state.status === "playing";
    }

    nextBtn.addEventListener("click", () => {
      stateRef.value = generateStage(stateRef.value.levelNo + 1);
      flood(stateRef.value);
      save(stateRef.value);
      render();
    });

    restartBtn.addEventListener("click", () => {
      stateRef.value = generateStage(1);
      flood(stateRef.value);
      save(stateRef.value);
      render();
    });

    document.getElementById("resetBtn").addEventListener("click", () => {
      stateRef.value = generateStage(stateRef.value.levelNo);
      flood(stateRef.value);
      save(stateRef.value);
      render();
    });

    return { render };
  }

  function init() {
    let state = load() || generateStage(1);
    const stateRef = { value: state };
    flood(stateRef.value);
    save(stateRef.value);

    const { render } = makeRenderer(stateRef);
    render();
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { generateStage, rotateTile, flood, SOURCE, CORE };
  } else {
    window.addEventListener("DOMContentLoaded", init);
  }
})();
