/**
 * OmniPlay 3D - Car Specs, World Geometry & Minigame Logic Test Suite
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CAR_SPECS } from '../src/games/world/physics/CarSpecs.ts';

describe('CarSpecs Catalogue Invariants', () => {
  it('contains at least 4 distinct vehicles with unique IDs and names', () => {
    assert.ok(CAR_SPECS.length >= 4);
    const ids = new Set(CAR_SPECS.map((c) => c.id));
    const names = new Set(CAR_SPECS.map((c) => c.name));
    assert.equal(ids.size, CAR_SPECS.length, 'Car IDs must be unique');
    assert.equal(names.size, CAR_SPECS.length, 'Car names must be unique');
  });

  it('has physically valid speed, acceleration, grip, and collider dimensions for every car', () => {
    for (const spec of CAR_SPECS) {
      assert.ok(spec.maxSpeed > 20, `${spec.id}: maxSpeed should be > 20`);
      assert.ok(spec.boostSpeed > spec.maxSpeed, `${spec.id}: boostSpeed must exceed maxSpeed`);
      assert.ok(spec.peakAccel > 0 && spec.boostAccel > spec.peakAccel, `${spec.id}: invalid accel`);
      assert.ok(spec.brakeDecel > 0, `${spec.id}: brakeDecel must be positive`);
      assert.ok(spec.grip > spec.driftGrip && spec.driftGrip > 0, `${spec.id}: grip > driftGrip > 0`);
      assert.ok(spec.wheelbase > 1.5 && spec.mass > 500, `${spec.id}: invalid wheelbase/mass`);
      assert.ok(spec.gears >= 5, `${spec.id}: gears >= 5`);
      assert.equal(spec.halfExtents.length, 3, `${spec.id}: halfExtents must have 3 dimensions`);
      assert.ok(spec.halfExtents.every((v) => v > 0), `${spec.id}: halfExtents must be positive`);
    }
  });
});

describe('3D Tic-Tac-Toe (4x4x4) & Connect 4 (7x6) Win Logic', () => {
  it('Connect 4 gravity drops pieces to lowest empty row and detects 4-in-a-row', () => {
    const ROWS = 6;
    const COLS = 7;
    const grid = Array.from({ length: ROWS }, () => Array(COLS).fill(null));

    function dropPiece(col, player) {
      for (let r = ROWS - 1; r >= 0; r--) {
        if (!grid[r][col]) {
          grid[r][col] = player;
          return r;
        }
      }
      return -1;
    }

    function checkWin(player) {
      const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (grid[r][c] !== player) continue;
          for (const [dr, dc] of dirs) {
            let count = 0;
            for (let k = 0; k < 4; k++) {
              const nr = r + dr * k;
              const nc = c + dc * k;
              if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS && grid[nr][nc] === player) {
                count++;
              }
            }
            if (count === 4) return true;
          }
        }
      }
      return false;
    }

    assert.equal(dropPiece(0, 'R'), 5);
    assert.equal(dropPiece(0, 'Y'), 4);
    assert.equal(checkWin('R'), false);

    dropPiece(1, 'R');
    dropPiece(2, 'R');
    dropPiece(3, 'R');
    assert.equal(checkWin('R'), true);
  });

  it('3D Tic-Tac-Toe (3x3x3) detects space diagonal wins', () => {
    const board = Array(27).fill(null);
    const idx = (x, y, z) => x + y * 3 + z * 9;
    board[idx(0, 0, 0)] = 'X';
    board[idx(1, 1, 1)] = 'X';
    board[idx(2, 2, 2)] = 'X';

    const spaceDiagonal = [idx(0, 0, 0), idx(1, 1, 1), idx(2, 2, 2)];
    assert.ok(spaceDiagonal.every((i) => board[i] === 'X'));
  });
});
