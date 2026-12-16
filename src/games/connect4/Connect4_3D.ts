import * as THREE from 'three';
import { BaseGameEngine } from '../GameEngine';
import { soundEngine } from '@/lib/soundEngine';
import { GameMode, AIDifficulty } from '@/lib/types';

export type Connect4Piece = 'RED' | 'YELLOW' | null;

export interface Connect4Status {
  currentTurn: 'YELLOW' | 'RED';
  winner: 'YELLOW' | 'RED' | 'draw' | null;
  winningLine: [number, number][] | null;
  isAiThinking: boolean;
  scoreYellow: number;
  scoreRed: number;
  draws: number;
}

export class Connect4_3D extends BaseGameEngine {
  public static readonly COLS = 7;
  public static readonly ROWS = 6;

  // Board state: [col][row] (row 0 is bottom, row 5 is top)
  private board: Connect4Piece[][] = Array.from({ length: 7 }, () => Array(6).fill(null));
  private pieceObjects: (THREE.Group | null)[][] = Array.from({ length: 7 }, () => Array(6).fill(null));

  private columnDropTriggers: THREE.Mesh[] = [];
  private ghostChip: THREE.Group | null = null;
  private hoveredCol: number | null = null;
  private winBeams: THREE.Mesh[] = [];

  // Configuration
  public mode: GameMode = 'vs-ai';
  public aiDifficulty: AIDifficulty = 'hard';
  public localPiece: 'YELLOW' | 'RED' = 'YELLOW';
  public onOnlineDrop?: (col: number) => void;
  public currentTurn: 'YELLOW' | 'RED' = 'YELLOW';
  public isGameOver = false;
  public isAiThinking = false;
  private lastWinner: 'YELLOW' | 'RED' | 'draw' | null = null;
  private aiTimer: ReturnType<typeof setTimeout> | null = null;

  // Scores
  public scoreYellow = 0;
  public scoreRed = 0;
  public draws = 0;

  public onStateUpdate?: (status: Connect4Status) => void;

  // Materials
  private frameMaterial!: THREE.MeshStandardMaterial;
  private yellowMaterial!: THREE.MeshStandardMaterial;
  private redMaterial!: THREE.MeshStandardMaterial;
  private ghostMaterial!: THREE.MeshBasicMaterial;

  constructor() {
    super();
    this.spherical.radius = 12;
    this.spherical.theta = Math.PI / 4;
    this.spherical.phi = Math.PI / 2.6;
    this.target.set(0, 2.0, 0);
  }

  protected setupGame() {
    this.initMaterials();
    this.createArena();
    this.createConnect4Rack();
    this.createColumnTriggers();
    this.createGhostChip();
    this.notifyStatus();
  }

  private initMaterials() {
    this.frameMaterial = new THREE.MeshStandardMaterial({
      color: 0x2563eb, // Iconic vibrant electric blue
      roughness: 0.35,
      metalness: 0.15,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.15,
    });

    this.yellowMaterial = new THREE.MeshStandardMaterial({
      color: 0xfacc15, // Radiant vibrant gold
      roughness: 0.25,
      metalness: 0.6,
      emissive: 0xeab308,
      emissiveIntensity: 0.35,
    });

    this.redMaterial = new THREE.MeshStandardMaterial({
      color: 0xef4444, // Radiant ruby red
      roughness: 0.25,
      metalness: 0.6,
      emissive: 0xdc2626,
      emissiveIntensity: 0.35,
    });

    this.ghostMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.55,
      wireframe: true,
    });
  }

  private createArena() {
    // Premium Gaming Pedestal Mat
    const matGeo = new THREE.CylinderGeometry(5.2, 5.6, 0.4, 32);
    const matMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.6,
      metalness: 0.4,
    });
    const mat = new THREE.Mesh(matGeo, matMat);
    mat.position.y = 0.2;
    mat.receiveShadow = true;
    this.scene.add(mat);

    // Glowing cyan neon ring decal
    const ringGeo = new THREE.RingGeometry(4.2, 4.5, 48);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.41;
    this.scene.add(ring);

    // Dedicated Studio Keylight & Board Spotlight
    const boardSpot = new THREE.SpotLight(0xffffff, 4.0, 30, Math.PI / 3, 0.35);
    boardSpot.position.set(0, 12, 8);
    boardSpot.target.position.set(0, 2.5, 0);
    this.scene.add(boardSpot, boardSpot.target);

    // Soft Cyan Rim Fill Light
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.4);
    rimLight.position.set(0, 6, -8);
    this.scene.add(rimLight);
  }

  private createConnect4Rack() {
    const rackGroup = new THREE.Group();

    // Side legs
    const legGeo = new THREE.BoxGeometry(0.3, 4.4, 1.2);
    const leftLeg = new THREE.Mesh(legGeo, this.frameMaterial);
    leftLeg.position.set(-3.2, 2.2, 0);
    leftLeg.castShadow = true;

    const rightLeg = new THREE.Mesh(legGeo, this.frameMaterial);
    rightLeg.position.set(3.2, 2.2, 0);
    rightLeg.castShadow = true;

    // Bottom rail
    const bottomRail = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.4, 0.6), this.frameMaterial);
    bottomRail.position.set(0, 0.6, 0);

    // Top rail
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.4, 0.6), this.frameMaterial);
    topRail.position.set(0, 4.4, 0);

    rackGroup.add(leftLeg, rightLeg, bottomRail, topRail);

    // Vertical column separator bars
    for (let c = -3; c <= 3; c++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.6, 0.5), this.frameMaterial);
      bar.position.set(c * 0.85, 2.5, 0);
      rackGroup.add(bar);
    }

    // Horizontal shelf pegs
    for (let r = 0; r <= 6; r++) {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.06, 0.5), this.frameMaterial);
      shelf.position.set(0, 0.8 + r * 0.56, 0);
      rackGroup.add(shelf);
    }

    this.scene.add(rackGroup);
  }

  private createColumnTriggers() {
    this.columnDropTriggers = [];
    // Full-rack height triggers so clicking/tapping anywhere on a column drops a token
    const triggerGeo = new THREE.BoxGeometry(0.82, 4.4, 1.2);
    const triggerMat = new THREE.MeshBasicMaterial({ visible: false });

    for (let col = 0; col < Connect4_3D.COLS; col++) {
      const trigger = new THREE.Mesh(triggerGeo, triggerMat);
      trigger.position.set((col - 3) * 0.85, 2.7, 0);
      trigger.userData = { colIndex: col };
      this.scene.add(trigger);
      this.columnDropTriggers.push(trigger);
    }
  }

  private createGhostChip() {
    const geo = new THREE.CylinderGeometry(0.36, 0.36, 0.18, 24);
    const mesh = new THREE.Mesh(geo, this.ghostMaterial);
    mesh.rotation.x = Math.PI / 2;

    this.ghostChip = new THREE.Group();
    this.ghostChip.add(mesh);
    this.ghostChip.position.set(0, 5.0, 0);
    this.ghostChip.visible = false;
    this.scene.add(this.ghostChip);
  }

  protected onGamePointerDown(_e: PointerEvent) {}

  protected onGamePointerMove(_e: PointerEvent) {
    if (this.isGameOver || this.isAiThinking) {
      if (this.ghostChip) this.ghostChip.visible = false;
      return;
    }

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.columnDropTriggers);

    if (hits.length > 0) {
      const col = hits[0].object.userData.colIndex as number;
      if (this.canDrop(col)) {
        this.hoveredCol = col;
        if (this.ghostChip) {
          this.ghostMaterial.color.set(this.currentTurn === 'YELLOW' ? 0xfacc15 : 0xef4444);
          this.ghostChip.position.x = (col - 3) * 0.85;
          this.ghostChip.position.y = 4.8;
          this.ghostChip.visible = true;
        }
        return;
      }
    }

    this.hoveredCol = null;
    if (this.ghostChip) this.ghostChip.visible = false;
  }

  protected onGamePointerUp(e: PointerEvent) {
    const deltaMove = Math.hypot(e.clientX - this.dragStartX, e.clientY - this.dragStartY);
    if (deltaMove > 8) return;

    if (this.isGameOver || this.isAiThinking) return;
    if (this.mode === 'online' && this.currentTurn !== this.localPiece) return;

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.columnDropTriggers);

    if (hits.length > 0) {
      const col = hits[0].object.userData.colIndex as number;
      if (this.canDrop(col)) {
        this.dropToken(col, this.currentTurn);
      }
    }
  }

  private canDrop(col: number): boolean {
    return this.board[col][Connect4_3D.ROWS - 1] === null;
  }

  private getLowestEmptyRow(col: number): number {
    for (let r = 0; r < Connect4_3D.ROWS; r++) {
      if (this.board[col][r] === null) return r;
    }
    return -1;
  }

  /** Public read-only snapshot for HUD / MCP AI agents */
  public getBoardSnapshot(): { board: Connect4Piece[][]; validCols: number[] } {
    const validCols: number[] = [];
    for (let c = 0; c < Connect4_3D.COLS; c++) {
      if (this.canDrop(c)) validCols.push(c);
    }
    return {
      board: this.board.map((col) => [...col]),
      validCols,
    };
  }

  /** Picks a strong tactical column for whichever turn is active */
  public getSuggestedColumn(piece: 'YELLOW' | 'RED' = this.currentTurn): number {
    const opp: 'YELLOW' | 'RED' = piece === 'YELLOW' ? 'RED' : 'YELLOW';
    const validCols: number[] = [];
    for (let c = 0; c < Connect4_3D.COLS; c++) {
      if (this.canDrop(c)) validCols.push(c);
    }
    if (validCols.length === 0) return -1;

    for (const c of validCols) {
      const r = this.getLowestEmptyRow(c);
      this.board[c][r] = piece;
      const win = this.checkWin(piece);
      this.board[c][r] = null;
      if (win) return c;
    }
    for (const c of validCols) {
      const r = this.getLowestEmptyRow(c);
      this.board[c][r] = opp;
      const win = this.checkWin(opp);
      this.board[c][r] = null;
      if (win) return c;
    }
    for (const pref of [3, 2, 4, 1, 5, 0, 6]) {
      if (validCols.includes(pref)) return pref;
    }
    return validCols[0];
  }

  public applyRemoteDrop(col: number) {
    if (this.mode !== 'online') return;
    this.dropToken(col, this.currentTurn, true);
  }

  public dropToken(col: number, piece: 'YELLOW' | 'RED', fromRemote = false) {
    if (!this.canDrop(col) || this.isGameOver) return;

    const row = this.getLowestEmptyRow(col);
    if (row === -1) return;

    this.board[col][row] = piece;
    soundEngine.playPlace(piece === 'YELLOW' ? 'X' : 'O');
    if (!fromRemote && this.mode === 'online') {
      this.onOnlineDrop?.(col);
    }

    // Create 3D Token
    const tokenGroup = new THREE.Group();
    const tokenGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.18, 24);
    const tokenMat = piece === 'YELLOW' ? this.yellowMaterial : this.redMaterial;
    const mesh = new THREE.Mesh(tokenGeo, tokenMat);
    mesh.rotation.x = Math.PI / 2;
    mesh.castShadow = true;
    tokenGroup.add(mesh);

    const targetX = (col - 3) * 0.85;
    const targetY = 1.1 + row * 0.56;
    tokenGroup.position.set(targetX, 5.2, 0); // Drop start height
    tokenGroup.userData = { targetY, vy: -0.08 };

    this.scene.add(tokenGroup);
    this.pieceObjects[col][row] = tokenGroup;

    if (this.ghostChip) this.ghostChip.visible = false;

    // Check Win or Draw
    const winningLine = this.checkWin(piece);
    if (winningLine) {
      this.handleGameOver(piece, winningLine);
      return;
    }

    if (this.isBoardFull()) {
      this.handleGameOver('draw', null);
      return;
    }

    // Next turn
    this.currentTurn = this.currentTurn === 'YELLOW' ? 'RED' : 'YELLOW';
    this.notifyStatus();

    // AI Move
    if (this.mode === 'vs-ai' && this.currentTurn === 'RED') {
      this.triggerAiMove();
    }
  }

  private checkWin(piece: 'YELLOW' | 'RED'): [number, number][] | null {
    const C = Connect4_3D.COLS;
    const R = Connect4_3D.ROWS;

    // 1. Horizontal
    for (let r = 0; r < R; r++) {
      for (let c = 0; c <= C - 4; c++) {
        if (
          this.board[c][r] === piece &&
          this.board[c + 1][r] === piece &&
          this.board[c + 2][r] === piece &&
          this.board[c + 3][r] === piece
        ) {
          return [
            [c, r],
            [c + 1, r],
            [c + 2, r],
            [c + 3, r],
          ];
        }
      }
    }

    // 2. Vertical
    for (let c = 0; c < C; c++) {
      for (let r = 0; r <= R - 4; r++) {
        if (
          this.board[c][r] === piece &&
          this.board[c][r + 1] === piece &&
          this.board[c][r + 2] === piece &&
          this.board[c][r + 3] === piece
        ) {
          return [
            [c, r],
            [c, r + 1],
            [c, r + 2],
            [c, r + 3],
          ];
        }
      }
    }

    // 3. Diagonal Up-Right (/)
    for (let c = 0; c <= C - 4; c++) {
      for (let r = 0; r <= R - 4; r++) {
        if (
          this.board[c][r] === piece &&
          this.board[c + 1][r + 1] === piece &&
          this.board[c + 2][r + 2] === piece &&
          this.board[c + 3][r + 3] === piece
        ) {
          return [
            [c, r],
            [c + 1, r + 1],
            [c + 2, r + 2],
            [c + 3, r + 3],
          ];
        }
      }
    }

    // 4. Diagonal Down-Right (\)
    for (let c = 0; c <= C - 4; c++) {
      for (let r = 3; r < R; r++) {
        if (
          this.board[c][r] === piece &&
          this.board[c + 1][r - 1] === piece &&
          this.board[c + 2][r - 2] === piece &&
          this.board[c + 3][r - 3] === piece
        ) {
          return [
            [c, r],
            [c + 1, r - 1],
            [c + 2, r - 2],
            [c + 3, r - 3],
          ];
        }
      }
    }

    return null;
  }

  private isBoardFull(): boolean {
    return this.board.every((col) => col[Connect4_3D.ROWS - 1] !== null);
  }

  private handleGameOver(winner: 'YELLOW' | 'RED' | 'draw', line: [number, number][] | null) {
    this.isGameOver = true;
    this.lastWinner = winner;

    if (winner === 'YELLOW') {
      this.scoreYellow++;
      soundEngine.playWin();
    } else if (winner === 'RED') {
      this.scoreRed++;
      soundEngine.playWin();
    } else {
      this.draws++;
      soundEngine.playDraw();
    }

    if (line) {
      this.spawnWinningBeam(line);
    }

    this.notifyStatus(winner, line);
  }

  private spawnWinningBeam(line: [number, number][]) {
    const startCol = line[0][0];
    const startRow = line[0][1];
    const endCol = line[3][0];
    const endRow = line[3][1];

    const p1 = new THREE.Vector3((startCol - 3) * 0.85, 1.1 + startRow * 0.56, 0.12);
    const p2 = new THREE.Vector3((endCol - 3) * 0.85, 1.1 + endRow * 0.56, 0.12);

    const length = p1.distanceTo(p2) + 0.6;
    const geo = new THREE.CylinderGeometry(0.12, 0.12, length, 16);
    const mat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
    const beam = new THREE.Mesh(geo, mat);

    const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
    beam.position.copy(mid);
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3().subVectors(p2, p1).normalize());

    this.scene.add(beam);
    this.winBeams.push(beam);
  }

  private triggerAiMove() {
    this.isAiThinking = true;
    this.notifyStatus();

    if (this.aiTimer) clearTimeout(this.aiTimer);
    this.aiTimer = setTimeout(() => {
      this.aiTimer = null;
      if (this.isGameOver) return;
      const col = this.computeBestMove();
      this.isAiThinking = false;
      this.dropToken(col, 'RED');
    }, 450);
  }

  private computeBestMove(): number {
    const validCols = [];
    for (let c = 0; c < Connect4_3D.COLS; c++) {
      if (this.canDrop(c)) validCols.push(c);
    }
    if (validCols.length === 0) return 3;

    // Easy: 65% random play, 35% tactical
    if (this.aiDifficulty === 'easy' && Math.random() < 0.65) {
      return validCols[Math.floor(Math.random() * validCols.length)];
    }

    // 1. Can AI win on this turn?
    for (const c of validCols) {
      const r = this.getLowestEmptyRow(c);
      this.board[c][r] = 'RED';
      const win = this.checkWin('RED');
      this.board[c][r] = null;
      if (win) return c;
    }

    // 2. Can player win next turn? Block them!
    for (const c of validCols) {
      const r = this.getLowestEmptyRow(c);
      this.board[c][r] = 'YELLOW';
      const win = this.checkWin('YELLOW');
      this.board[c][r] = null;
      if (win) return c;
    }

    // 3. Hard difficulty: 3-ply lookahead avoiding setup moves that hand opponent a win
    if (this.aiDifficulty === 'hard') {
      const safeCols = validCols.filter((c) => {
        const r = this.getLowestEmptyRow(c);
        this.board[c][r] = 'RED';
        let handsWin = false;
        const above = r + 1;
        if (above < Connect4_3D.ROWS) {
          this.board[c][above] = 'YELLOW';
          handsWin = !!this.checkWin('YELLOW');
          this.board[c][above] = null;
        }
        this.board[c][r] = null;
        return !handsWin;
      });

      const pool = safeCols.length > 0 ? safeCols : validCols;
      let bestCol = pool[0];
      let bestScore = -Infinity;
      for (const c of pool) {
        const r = this.getLowestEmptyRow(c);
        this.board[c][r] = 'RED';
        const score = this.minimaxC4(2, -Infinity, Infinity, false) + (3 - Math.abs(3 - c)) * 2;
        this.board[c][r] = null;
        if (score > bestScore) {
          bestScore = score;
          bestCol = c;
        }
      }
      return bestCol;
    }

    // 4. Center column preference (medium / fallback)
    const preferences = [3, 2, 4, 1, 5, 0, 6];
    for (const pref of preferences) {
      if (validCols.includes(pref)) return pref;
    }

    return validCols[0];
  }

  private minimaxC4(depth: number, alpha: number, beta: number, maximizing: boolean): number {
    if (this.checkWin('RED')) return 1000 + depth;
    if (this.checkWin('YELLOW')) return -1000 - depth;
    if (depth === 0 || this.isBoardFull()) return this.evaluateBoardC4();

    const order = [3, 2, 4, 1, 5, 0, 6];
    if (maximizing) {
      let best = -Infinity;
      for (const c of order) {
        if (!this.canDrop(c)) continue;
        const r = this.getLowestEmptyRow(c);
        this.board[c][r] = 'RED';
        best = Math.max(best, this.minimaxC4(depth - 1, alpha, beta, false));
        this.board[c][r] = null;
        alpha = Math.max(alpha, best);
        if (beta <= alpha) break;
      }
      return best;
    } else {
      let best = Infinity;
      for (const c of order) {
        if (!this.canDrop(c)) continue;
        const r = this.getLowestEmptyRow(c);
        this.board[c][r] = 'YELLOW';
        best = Math.min(best, this.minimaxC4(depth - 1, alpha, beta, true));
        this.board[c][r] = null;
        beta = Math.min(beta, best);
        if (beta <= alpha) break;
      }
      return best;
    }
  }

  private evaluateBoardC4(): number {
    let score = 0;
    const centerCol = 3;
    for (let r = 0; r < Connect4_3D.ROWS; r++) {
      if (this.board[centerCol][r] === 'RED') score += 4;
      else if (this.board[centerCol][r] === 'YELLOW') score -= 4;
    }
    return score;
  }

  private notifyStatus(
    winner: 'YELLOW' | 'RED' | 'draw' | null = this.isGameOver ? this.lastWinner : null,
    winningLine: [number, number][] | null = null
  ) {
    if (this.onStateUpdate) {
      this.onStateUpdate({
        currentTurn: this.currentTurn,
        winner,
        winningLine,
        isAiThinking: this.isAiThinking,
        scoreYellow: this.scoreYellow,
        scoreRed: this.scoreRed,
        draws: this.draws,
      });
    }
  }

  protected update(_delta: number) {
    // Gravity Drop Physics for Chips
    for (let c = 0; c < Connect4_3D.COLS; c++) {
      for (let r = 0; r < Connect4_3D.ROWS; r++) {
        const piece = this.pieceObjects[c][r];
        if (piece && piece.userData.targetY !== undefined) {
          if (piece.position.y > piece.userData.targetY) {
            piece.position.y += piece.userData.vy;
            piece.userData.vy -= 0.016; // Gravity
            if (piece.position.y <= piece.userData.targetY) {
              piece.position.y = piece.userData.targetY;
              piece.userData.targetY = undefined;
              soundEngine.playThud(0.18, 140);
            }
          }
        }
      }
    }
  }

  public reset() {
    if (this.aiTimer) {
      clearTimeout(this.aiTimer);
      this.aiTimer = null;
    }
    this.board = Array.from({ length: 7 }, () => Array(6).fill(null));
    this.isGameOver = false;
    this.lastWinner = null;
    this.isAiThinking = false;
    this.currentTurn = 'YELLOW';

    for (let c = 0; c < Connect4_3D.COLS; c++) {
      for (let r = 0; r < Connect4_3D.ROWS; r++) {
        const piece = this.pieceObjects[c][r];
        if (piece) {
          this.scene.remove(piece);
          this.pieceObjects[c][r] = null;
        }
      }
    }

    this.winBeams.forEach((b) => this.scene.remove(b));
    this.winBeams = [];

    this.notifyStatus();
  }

  public destroy() {
    if (this.aiTimer) {
      clearTimeout(this.aiTimer);
      this.aiTimer = null;
    }
    super.destroy();
  }
}
