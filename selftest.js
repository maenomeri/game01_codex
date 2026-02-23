const { generateStage, rotateTile, flood, CORE } = require("./game.js");

const SIZE = 5;
const PATH = [0, 1, 2, 7, 12, 17, 22, 23, 24];
const SHAPES = {
  line: ["N", "S"],
  corner: ["N", "E"],
  tee: ["N", "E", "W"],
  cross: ["N", "E", "S", "W"],
  end: ["N"]
};
const DIRS = ["N", "E", "S", "W"];

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function openings(tile) {
  const base = SHAPES[tile.kind];
  return base.map((d) => DIRS[(DIRS.indexOf(d) + tile.rotation) % 4]);
}

function directionFromTo(from, to) {
  const d = to - from;
  if (d === -SIZE) return "N";
  if (d === SIZE) return "S";
  if (d === 1) return "E";
  return "W";
}

function solveToWin() {
  const state = generateStage(1);
  flood(state);

  for (let i = 1; i < PATH.length - 1 && state.status === "playing"; i++) {
    const idx = PATH[i];
    const prev = PATH[i - 1];
    const next = PATH[i + 1];
    const required = [directionFromTo(idx, prev), directionFromTo(idx, next)];

    for (let attempt = 0; attempt < 4 && state.status === "playing"; attempt++) {
      const dirs = openings(state.board[idx]);
      if (required.every((d) => dirs.includes(d))) break;
      rotateTile(state, idx);
    }
  }

  flood(state);
  return state;
}

function forceLoseByMoves() {
  const state = generateStage(1);
  flood(state);
  while (state.status === "playing") {
    rotateTile(state, 1);
  }
  return state;
}

function run() {
  const winState = solveToWin();
  assert(winState.status === "win", "Win path failed");
  assert(winState.board[CORE].powered, "Core should be powered on win");

  const loseState = forceLoseByMoves();
  assert(loseState.status === "lose", "Lose path failed");

  console.log("Selftest passed:");
  console.log("- start to clear: OK");
  console.log("- start to game over: OK");
}

run();
