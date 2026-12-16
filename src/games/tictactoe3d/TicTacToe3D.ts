import * as THREE from 'three';
import { BaseGameEngine } from '../GameEngine';
import { soundEngine } from '@/lib/soundEngine';
import { GameMode, AIDifficulty, PlayerSymbol } from '@/lib/types';

export interface GameStatus {
  currentTurn: 'X' | 'O';
  winner: 'X' | 'O' | 'draw' | null;
  winningLine: number[] | null;
  isAiThinking: boolean;
  scoreX: number;
  scoreO: number;
  draws: number;
}

export class TicTacToe3D extends BaseGameEngine {
  private board: PlayerSymbol[] = Array(9).fill(null);
  private cellMeshes: THREE.Mesh[] = [];
  private pieceObjects: (THREE.Group | null)[] = Array(9).fill(null);
  private ghostPiece: THREE.Group | null = null;
  private hoveredIndex: number | null = null;
  private winBeam: THREE.Mesh | null = null;

  // Game configuration
  public mode: GameMode = 'vs-ai';
  public aiDifficulty: AIDifficulty = 'hard';
  public localSymbol: 'X' | 'O' = 'X';
  public onOnlineMove?: (index: number) => void;
  public is3DMode: boolean = false; // 3x3 vs 3x3x3 Qubic
  public currentTurn: 'X' | 'O' = 'X';
  public isGameOver: boolean = false;
  public isAiThinking: boolean = false;
  private lastWinner: 'X' | 'O' | 'draw' | null = null;
  private aiTimer: ReturnType<typeof setTimeout> | null = null;
  private ghostXGroup: THREE.Group | null = null;
  private ghostOMesh: THREE.Mesh | null = null;

  // Scores
  public scoreX: number = 0;
  public scoreO: number = 0;
  public draws: number = 0;

  // Callback to inform UI
  public onStateUpdate?: (status: GameStatus) => void;

  // Materials (Shared to optimize draw calls and memory)
  private gridMaterial!: THREE.MeshStandardMaterial;
  private cellHoverMaterial!: THREE.MeshStandardMaterial;
  private xMaterial!: THREE.MeshStandardMaterial;
  private oMaterial!: THREE.MeshStandardMaterial;
  private ghostMaterial!: THREE.MeshBasicMaterial;

  constructor() {
    super();
    this.spherical.radius = 12;
    this.spherical.theta = Math.PI / 4;
    this.spherical.phi = Math.PI / 3.4;
  }

  protected setupGame() {
    this.initMaterials();
    this.createArena();
    this.createBoardCells();
    this.createGhostPiece();
    this.notifyState();
  }

  private initMaterials() {
    this.gridMaterial = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.4,
      metalness: 0.4,
    });

    this.cellHoverMaterial = new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      emissive: 0x00f0ff,
      emissiveIntensity: 0.6,
      roughness: 0.2,
      metalness: 0.5,
      transparent: true,
      opacity: 0.65,
    });

    // Metallic Electric Cyan for X
    this.xMaterial = new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      roughness: 0.2,
      metalness: 0.9,
      emissive: 0x00f0ff,
      emissiveIntensity: 0.45,
    });

    // Polished Warm Gold for O
    this.oMaterial = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      roughness: 0.2,
      metalness: 0.9,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.45,
    });

    this.ghostMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.45,
      wireframe: true,
    });
  }

  private createArena() {
    // Pedestal base
    const baseGeo = new THREE.CylinderGeometry(5.8, 6.4, 0.6, 32);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.5,
      metalness: 0.4,
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.y = -0.6;
    baseMesh.receiveShadow = true;
    this.scene.add(baseMesh);

    // Glowing rim under pedestal
    const ringGeo = new THREE.RingGeometry(6.1, 6.4, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      side: THREE.DoubleSide,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = -0.89;
    this.scene.add(ringMesh);

    // Inner board slab
    const boardSlabGeo = new THREE.BoxGeometry(6.6, 0.4, 6.6);
    const slabMesh = new THREE.Mesh(boardSlabGeo, this.gridMaterial);
    slabMesh.position.y = -0.15;
    slabMesh.receiveShadow = true;
    this.scene.add(slabMesh);

    // Glowing neon grid divider lines (4 intersecting bars)
    const lineMat = new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      emissive: 0x00b4d8,
      emissiveIntensity: 0.85,
      roughness: 0.2,
      metalness: 0.8,
    });

    const barGeo1 = new THREE.BoxGeometry(0.14, 0.16, 6.1);
    const barGeo2 = new THREE.BoxGeometry(6.1, 0.16, 0.14);

    const b1 = new THREE.Mesh(barGeo1, lineMat);
    b1.position.set(-1.0, 0.08, 0);
    const b2 = new THREE.Mesh(barGeo1, lineMat);
    b2.position.set(1.0, 0.08, 0);
    const b3 = new THREE.Mesh(barGeo2, lineMat);
    b3.position.set(0, 0.08, -1.0);
    const b4 = new THREE.Mesh(barGeo2, lineMat);
    b4.position.set(0, 0.08, 1.0);

    // Outer glowing border frame
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.6,
      roughness: 0.3,
      metalness: 0.6,
    });
    const f1 = new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.14, 0.12), frameMat);
    f1.position.set(0, 0.08, -3.05);
    const f2 = new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.14, 0.12), frameMat);
    f2.position.set(0, 0.08, 3.05);
    const f3 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 6.3), frameMat);
    f3.position.set(-3.05, 0.08, 0);
    const f4 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 6.3), frameMat);
    f4.position.set(3.05, 0.08, 0);

    this.scene.add(b1, b2, b3, b4, f1, f2, f3, f4);
  }

  private createBoardCells() {
    this.cellMeshes = [];
    const cellGeo = new THREE.BoxGeometry(1.85, 0.1, 1.85);

    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        const index = row * 3 + col;
        const cellMat = new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          emissive: 0x1e293b,
          emissiveIntensity: 0.35,
          roughness: 0.4,
          metalness: 0.4,
          transparent: true,
          opacity: 0.85,
        });
        const cell = new THREE.Mesh(cellGeo, cellMat);
        cell.position.set((col - 1) * 2.0, 0.06, (row - 1) * 2.0);
        cell.userData = { index, row, col };
        cell.receiveShadow = true;
        this.scene.add(cell);
        this.cellMeshes.push(cell);
      }
    }
  }

  private createGhostPiece() {
    this.ghostPiece = new THREE.Group();

    const xGroup = new THREE.Group();
    const bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 1.5), this.ghostMaterial);
    bar1.rotation.y = Math.PI / 4;
    const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 1.5), this.ghostMaterial);
    bar2.rotation.y = -Math.PI / 4;
    xGroup.add(bar1, bar2);
    this.ghostXGroup = xGroup;

    const oMesh = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.15, 12, 24), this.ghostMaterial);
    oMesh.rotation.x = Math.PI / 2;
    oMesh.visible = false;
    this.ghostOMesh = oMesh;

    this.ghostPiece.add(xGroup, oMesh);
    this.ghostPiece.visible = false;
    this.scene.add(this.ghostPiece);
  }

  private syncGhostAppearance() {
    if (this.ghostXGroup) this.ghostXGroup.visible = this.currentTurn === 'X';
    if (this.ghostOMesh) this.ghostOMesh.visible = this.currentTurn === 'O';
    this.ghostMaterial.color.set(this.currentTurn === 'X' ? 0x00f0ff : 0xfbbf24);
  }

  private createXMesh(): THREE.Group {
    const group = new THREE.Group();
    const length = 1.4;
    const radius = 0.14;
    const cylGeo = new THREE.CylinderGeometry(radius, radius, length, 16);

    const bar1 = new THREE.Mesh(cylGeo, this.xMaterial);
    bar1.rotation.z = Math.PI / 4;
    bar1.castShadow = true;

    const bar2 = new THREE.Mesh(cylGeo, this.xMaterial);
    bar2.rotation.z = -Math.PI / 4;
    bar2.castShadow = true;

    group.add(bar1, bar2);
    group.rotation.x = Math.PI / 2;
    return group;
  }

  private createOMesh(): THREE.Group {
    const group = new THREE.Group();
    const torusGeo = new THREE.TorusGeometry(0.55, 0.15, 16, 32);
    const mesh = new THREE.Mesh(torusGeo, this.oMaterial);
    mesh.rotation.x = Math.PI / 2;
    mesh.castShadow = true;
    group.add(mesh);
    return group;
  }

  protected onGamePointerMove(_e: PointerEvent) {
    if (this.isGameOver || this.isAiThinking) {
      if (this.ghostPiece) this.ghostPiece.visible = false;
      return;
    }

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const intersects = this.raycaster.intersectObjects(this.cellMeshes);

    if (intersects.length > 0) {
      const hit = intersects[0].object as THREE.Mesh;
      const idx = hit.userData.index as number;

      if (this.board[idx] === null) {
        if (this.hoveredIndex !== idx) {
          this.hoveredIndex = idx;
          soundEngine.playHover();
        }
        if (this.ghostPiece) {
          this.syncGhostAppearance();
          this.ghostPiece.position.copy(hit.position);
          this.ghostPiece.position.y = 0.45;
          this.ghostPiece.visible = true;
        }
        return;
      }
    }

    this.hoveredIndex = null;
    if (this.ghostPiece) this.ghostPiece.visible = false;
  }

  protected onGamePointerDown(_e: PointerEvent) {
    // Handled on pointer up to prevent accidental moves while dragging camera
  }

  protected onGamePointerUp(e: PointerEvent) {
    // If user dragged more than a few pixels, treat as camera orbit, not a click
    const deltaMove = Math.hypot(e.clientX - this.dragStartX, e.clientY - this.dragStartY);
    if (deltaMove > 8) return;

    if (this.isGameOver || this.isAiThinking) return;
    if (this.mode === 'online' && this.currentTurn !== this.localSymbol) return;

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const intersects = this.raycaster.intersectObjects(this.cellMeshes);

    if (intersects.length > 0) {
      const hit = intersects[0].object as THREE.Mesh;
      const idx = hit.userData.index as number;

      if (this.board[idx] === null) {
        this.makeMove(idx, this.currentTurn);
      }
    }
  }

  /** Public read-only snapshot for HUD / MCP AI agents */
  public getBoardSnapshot(): { board: PlayerSymbol[]; emptyCells: number[] } {
    const emptyCells: number[] = [];
    for (let i = 0; i < this.board.length; i++) {
      if (this.board[i] === null) emptyCells.push(i);
    }
    return { board: [...this.board], emptyCells };
  }

  /** Picks a strong tactical cell index for the current turn */
  public getSuggestedMove(symbol: 'X' | 'O' = this.currentTurn): number {
    const empty = this.getBoardSnapshot().emptyCells;
    if (empty.length === 0) return -1;
    const opp: 'X' | 'O' = symbol === 'X' ? 'O' : 'X';

    for (const idx of empty) {
      const copy = [...this.board];
      copy[idx] = symbol;
      if (this.checkWin(copy, symbol)) return idx;
    }
    for (const idx of empty) {
      const copy = [...this.board];
      copy[idx] = opp;
      if (this.checkWin(copy, opp)) return idx;
    }
    if (empty.includes(4)) return 4;
    for (const corner of [0, 2, 6, 8]) {
      if (empty.includes(corner)) return corner;
    }
    return empty[0];
  }

  public applyRemoteMove(index: number) {
    if (this.mode !== 'online') return;
    this.makeMove(index, this.currentTurn, true);
  }

  public makeMove(index: number, symbol: 'X' | 'O', fromRemote = false) {
    if (this.board[index] !== null || this.isGameOver) return;

    this.board[index] = symbol;
    soundEngine.playPlace(symbol);
    if (!fromRemote && this.mode === 'online') {
      this.onOnlineMove?.(index);
    }

    // Spawn 3D piece with drop animation
    const cellMesh = this.cellMeshes[index];
    const piece = symbol === 'X' ? this.createXMesh() : this.createOMesh();
    piece.position.copy(cellMesh.position);
    piece.position.y = 3.5; // Start high for drop animation
    piece.userData = { targetY: 0.35, vy: -0.15 };
    this.scene.add(piece);
    this.pieceObjects[index] = piece;

    if (this.ghostPiece) this.ghostPiece.visible = false;

    // Check Win or Draw
    const winningLine = this.checkWin(this.board, symbol);
    if (winningLine) {
      this.handleGameOver(symbol, winningLine);
      return;
    }

    if (this.board.every((cell) => cell !== null)) {
      this.handleGameOver('draw', null);
      return;
    }

    // Switch turn
    this.currentTurn = this.currentTurn === 'X' ? 'O' : 'X';
    this.notifyState();

    // Trigger AI if in vs-ai mode and it's O's turn
    if (this.mode === 'vs-ai' && this.currentTurn === 'O') {
      this.isAiThinking = true;
      this.notifyState();
      if (this.aiTimer) clearTimeout(this.aiTimer);
      this.aiTimer = setTimeout(() => {
        this.aiTimer = null;
        this.triggerAiMove();
      }, 450);
    }
  }

  private triggerAiMove() {
    if (this.isGameOver) return;
    const bestMove = this.calculateBestAiMove();
    this.isAiThinking = false;
    if (bestMove !== -1) {
      this.makeMove(bestMove, 'O');
    }
  }

  private calculateBestAiMove(): number {
    const emptyIndices = this.board
      .map((val, idx) => (val === null ? idx : null))
      .filter((v): v is number => v !== null);

    if (emptyIndices.length === 0) return -1;

    // Easy: 70% random, 30% tactical
    if (this.aiDifficulty === 'easy') {
      if (Math.random() < 0.7) {
        return emptyIndices[Math.floor(Math.random() * emptyIndices.length)];
      }
    }

    // Medium: Block opponent wins or take available win, otherwise random
    if (this.aiDifficulty === 'medium') {
      for (const idx of emptyIndices) {
        const boardCopy = [...this.board];
        boardCopy[idx] = 'O';
        if (this.checkWin(boardCopy, 'O')) return idx;
      }
      for (const idx of emptyIndices) {
        const boardCopy = [...this.board];
        boardCopy[idx] = 'X';
        if (this.checkWin(boardCopy, 'X')) return idx;
      }
      return emptyIndices[Math.floor(Math.random() * emptyIndices.length)];
    }

    // Hard / Unbeatable Minimax
    let bestScore = -Infinity;
    let bestMove = emptyIndices[0];

    for (const idx of emptyIndices) {
      this.board[idx] = 'O';
      const score = this.minimax(this.board, 0, false);
      this.board[idx] = null;
      if (score > bestScore) {
        bestScore = score;
        bestMove = idx;
      }
    }
    return bestMove;
  }

  private minimax(board: PlayerSymbol[], depth: number, isMaximizing: boolean): number {
    if (this.checkWin(board, 'O')) return 10 - depth;
    if (this.checkWin(board, 'X')) return depth - 10;
    if (board.every((cell) => cell !== null)) return 0;

    if (isMaximizing) {
      let maxEval = -Infinity;
      for (let i = 0; i < 9; i++) {
        if (board[i] === null) {
          board[i] = 'O';
          const ev = this.minimax(board, depth + 1, false);
          board[i] = null;
          maxEval = Math.max(maxEval, ev);
        }
      }
      return maxEval;
    } else {
      let minEval = Infinity;
      for (let i = 0; i < 9; i++) {
        if (board[i] === null) {
          board[i] = 'X';
          const ev = this.minimax(board, depth + 1, true);
          board[i] = null;
          minEval = Math.min(minEval, ev);
        }
      }
      return minEval;
    }
  }

  private checkWin(board: PlayerSymbol[], symbol: 'X' | 'O'): number[] | null {
    const lines = [
      [0, 1, 2], [3, 4, 5], [6, 7, 8], // Rows
      [0, 3, 6], [1, 4, 7], [2, 5, 8], // Columns
      [0, 4, 8], [2, 4, 6],             // Diagonals
    ];

    for (const line of lines) {
      const [a, b, c] = line;
      if (board[a] === symbol && board[b] === symbol && board[c] === symbol) {
        return line;
      }
    }
    return null;
  }

  private handleGameOver(winner: 'X' | 'O' | 'draw', line: number[] | null) {
    this.isGameOver = true;
    this.lastWinner = winner;

    if (winner === 'draw') {
      this.draws++;
      soundEngine.playDraw();
    } else {
      if (winner === 'X') this.scoreX++;
      if (winner === 'O') this.scoreO++;
      soundEngine.playWin();

      if (line) {
        this.createWinBeam(line, winner);
      }
    }

    this.notifyState(winner, line);
  }

  private createWinBeam(line: number[], winner: 'X' | 'O') {
    const p1 = this.cellMeshes[line[0]].position;
    const p3 = this.cellMeshes[line[2]].position;

    const mid = new THREE.Vector3().addVectors(p1, p3).multiplyScalar(0.5);
    mid.y = 0.45;

    const length = p1.distanceTo(p3) + 1.2;
    const beamGeo = new THREE.CylinderGeometry(0.12, 0.12, length, 16);
    const beamMat = new THREE.MeshBasicMaterial({
      color: winner === 'X' ? 0x00f0ff : 0xffb703,
      transparent: true,
      opacity: 0.85,
    });

    this.winBeam = new THREE.Mesh(beamGeo, beamMat);
    this.winBeam.position.copy(mid);

    const dir = new THREE.Vector3().subVectors(p3, p1).normalize();
    const axis = new THREE.Vector3(0, 1, 0);
    this.winBeam.quaternion.setFromUnitVectors(axis, dir);

    this.scene.add(this.winBeam);
  }

  private notifyState(winner: 'X' | 'O' | 'draw' | null = null, winningLine: number[] | null = null) {
    if (this.onStateUpdate) {
      this.onStateUpdate({
        currentTurn: this.currentTurn,
        winner: winner ?? (this.isGameOver ? this.lastWinner : null),
        winningLine,
        isAiThinking: this.isAiThinking,
        scoreX: this.scoreX,
        scoreO: this.scoreO,
        draws: this.draws,
      });
    }
  }

  protected update(_delta: number) {
    // Animate piece drop physics smoothly
    for (let i = 0; i < 9; i++) {
      const piece = this.pieceObjects[i];
      if (piece && piece.userData.targetY !== undefined) {
        if (piece.position.y > piece.userData.targetY) {
          piece.position.y += piece.userData.vy;
          piece.userData.vy -= 0.015; // Gravity
          if (piece.position.y <= piece.userData.targetY) {
            piece.position.y = piece.userData.targetY;
            piece.userData.targetY = undefined;
          }
        }
      }
    }

    // Pulse win beam
    if (this.winBeam) {
      const scale = 1.0 + Math.sin(Date.now() * 0.008) * 0.15;
      this.winBeam.scale.set(scale, 1, scale);
    }
  }

  public reset() {
    if (this.aiTimer) {
      clearTimeout(this.aiTimer);
      this.aiTimer = null;
    }
    this.board = Array(9).fill(null);
    this.isGameOver = false;
    this.lastWinner = null;
    this.isAiThinking = false;
    this.currentTurn = 'X';

    // Remove pieces
    for (let i = 0; i < 9; i++) {
      if (this.pieceObjects[i]) {
        this.scene.remove(this.pieceObjects[i]!);
        this.pieceObjects[i] = null;
      }
    }

    // Remove win beam
    if (this.winBeam) {
      this.scene.remove(this.winBeam);
      this.winBeam = null;
    }

    this.notifyState();
  }

  public destroy() {
    if (this.aiTimer) {
      clearTimeout(this.aiTimer);
      this.aiTimer = null;
    }
    super.destroy();
  }
}
