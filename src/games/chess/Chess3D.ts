import * as THREE from 'three';
import { BaseArcadeEngine } from '../ArcadeTypes';
import { soundEngine } from '@/lib/soundEngine';

type Color = 'w' | 'b';
type Kind = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
interface Piece {
  c: Color;
  k: Kind;
}
interface Move {
  fr: number;
  fc: number;
  tr: number;
  tc: number;
}

const VALUE: Record<Kind, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };

export class Chess3D extends BaseArcadeEngine {
  private piecesGroup = new THREE.Group();
  private highlightsGroup = new THREE.Group();
  private squares: THREE.Mesh[] = [];
  private board: (Piece | null)[][] = [];
  private turn: Color = 'w';
  private selected: { r: number; c: number } | null = null;
  private legalFromSelected: Move[] = [];
  private isOver = false;
  private isAiThinking = false;
  private winnerText: string | null = null;
  private winnerColor: Color | 'draw' | null = null;
  private moveCount = 0;
  private downPos = { x: 0, y: 0 };
  private epTarget: { r: number; c: number } | null = null;
  private castling = { wK: true, wQ: true, bK: true, bQ: true };
  public localSide: Color = 'w';
  public onOnlineMove?: (m: { fr: number; fc: number; tr: number; tc: number }) => void;

  protected setupGame(): void {
    this.enableOrbit = true;
    this.spherical = { radius: 11.5, theta: 0, phi: Math.PI / 3.4 };
    this.setCameraTarget(0, 0, 0);

    this.scene.background = new THREE.Color(0x0b101d);

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(8.8, 0.35, 8.8),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.3 })
    );
    frame.position.y = -0.2;
    this.scene.add(frame);

    this.squares = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const isLight = (r + c) % 2 === 0;
        const sq = new THREE.Mesh(
          new THREE.BoxGeometry(0.98, 0.08, 0.98),
          new THREE.MeshStandardMaterial({
            color: isLight ? 0xe2e8f0 : 0x334155,
            roughness: 0.45,
            metalness: 0.1,
          })
        );
        sq.position.set(c - 3.5, 0, r - 3.5);
        sq.receiveShadow = true;
        sq.userData = { r, c };
        this.scene.add(sq);
        this.squares.push(sq);
      }
    }

    this.scene.add(this.highlightsGroup);
    this.scene.add(this.piecesGroup);
    this.reset();
  }

  public reset(): void {
    const backRank: Kind[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
    this.board = Array.from({ length: 8 }, () => Array(8).fill(null));
    for (let c = 0; c < 8; c++) {
      this.board[0][c] = { c: 'b', k: backRank[c] };
      this.board[1][c] = { c: 'b', k: 'p' };
      this.board[6][c] = { c: 'w', k: 'p' };
      this.board[7][c] = { c: 'w', k: backRank[c] };
    }
    this.turn = 'w';
    this.selected = null;
    this.legalFromSelected = [];
    this.isOver = false;
    this.isAiThinking = false;
    this.winnerText = null;
    this.winnerColor = null;
    this.moveCount = 0;
    this.epTarget = null;
    this.castling = { wK: true, wQ: true, bK: true, bQ: true };
    this.rebuildPieces();
    this.rebuildHighlights();
    this.emitState();
  }

  private buildPieceMesh(piece: Piece): THREE.Group {
    const g = new THREE.Group();
    const isWhite = piece.c === 'w';
    const mat = new THREE.MeshStandardMaterial({
      color: isWhite ? 0xf8fafc : 0x1e293b,
      roughness: isWhite ? 0.25 : 0.35,
      metalness: isWhite ? 0.2 : 0.45,
      emissive: isWhite ? 0x0f172a : 0x090d16,
      emissiveIntensity: 0.15,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: isWhite ? 0x38bdf8 : 0xf43f5e,
      roughness: 0.25,
    });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.14, 18), mat);
    base.position.y = 0.07;
    g.add(base);

    if (piece.k === 'p') {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 0.38, 14), mat);
      stem.position.y = 0.33;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 14), mat);
      head.position.y = 0.58;
      g.add(stem, head);
    } else if (piece.k === 'r') {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.62, 16), mat);
      tower.position.y = 0.45;
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.12, 8), trimMat);
      crown.position.y = 0.8;
      g.add(tower, crown);
    } else if (piece.k === 'n') {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.27, 0.55, 14), mat);
      body.position.y = 0.42;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.4), trimMat);
      head.position.set(0, 0.72, isWhite ? -0.06 : 0.06);
      g.add(body, head);
    } else if (piece.k === 'b') {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.26, 0.65, 14), mat);
      body.position.y = 0.46;
      const mitre = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.32, 14), trimMat);
      mitre.position.y = 0.88;
      g.add(body, mitre);
    } else if (piece.k === 'q') {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 0.78, 16), mat);
      body.position.y = 0.52;
      const crown = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 16), trimMat);
      crown.position.y = 0.98;
      g.add(body, crown);
    } else {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 0.86, 16), mat);
      body.position.y = 0.56;
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.08), trimMat);
      crossV.position.y = 1.1;
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.08), trimMat);
      crossH.position.y = 1.13;
      g.add(body, crossV, crossH);
    }
    return g;
  }

  private rebuildPieces() {
    while (this.piecesGroup.children.length > 0) {
      this.piecesGroup.remove(this.piecesGroup.children[0]);
    }
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = this.board[r][c];
        if (!p) continue;
        const mesh = this.buildPieceMesh(p);
        mesh.position.set(c - 3.5, 0.04, r - 3.5);
        this.piecesGroup.add(mesh);
      }
    }
  }

  private rebuildHighlights() {
    while (this.highlightsGroup.children.length > 0) {
      this.highlightsGroup.remove(this.highlightsGroup.children[0]);
    }
    if (this.selected) {
      const selRing = new THREE.Mesh(
        new THREE.RingGeometry(0.36, 0.44, 24),
        new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
      );
      selRing.rotation.x = -Math.PI / 2;
      selRing.position.set(this.selected.c - 3.5, 0.05, this.selected.r - 3.5);
      this.highlightsGroup.add(selRing);
    }
    for (const m of this.legalFromSelected) {
      const isCap = Boolean(this.board[m.tr][m.tc]);
      const dot = new THREE.Mesh(
        new THREE.CircleGeometry(isCap ? 0.32 : 0.16, 20),
        new THREE.MeshBasicMaterial({
          color: isCap ? 0xf43f5e : 0x10b981,
          transparent: true,
          opacity: 0.8,
          side: THREE.DoubleSide,
        })
      );
      dot.rotation.x = -Math.PI / 2;
      dot.position.set(m.tc - 3.5, 0.05, m.tr - 3.5);
      this.highlightsGroup.add(dot);
    }
  }

  private pseudoMoves(board: (Piece | null)[][], side: Color): Move[] {
    const moves: Move[] = [];
    const inBounds = (r: number, c: number) => r >= 0 && r < 8 && c >= 0 && c < 8;
    const addSlide = (r: number, c: number, dirs: [number, number][]) => {
      for (const [dr, dc] of dirs) {
        let nr = r + dr;
        let nc = c + dc;
        while (inBounds(nr, nc)) {
          const target = board[nr][nc];
          if (!target) moves.push({ fr: r, fc: c, tr: nr, tc: nc });
          else {
            if (target.c !== side) moves.push({ fr: r, fc: c, tr: nr, tc: nc });
            break;
          }
          nr += dr;
          nc += dc;
        }
      }
    };

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p || p.c !== side) continue;
        if (p.k === 'p') {
          const dir = side === 'w' ? -1 : 1;
          const startRow = side === 'w' ? 6 : 1;
          if (inBounds(r + dir, c) && !board[r + dir][c]) {
            moves.push({ fr: r, fc: c, tr: r + dir, tc: c });
            if (r === startRow && !board[r + dir * 2][c]) {
              moves.push({ fr: r, fc: c, tr: r + dir * 2, tc: c });
            }
          }
          for (const dc of [-1, 1]) {
            if (inBounds(r + dir, c + dc) && board[r + dir][c + dc]?.c === (side === 'w' ? 'b' : 'w')) {
              moves.push({ fr: r, fc: c, tr: r + dir, tc: c + dc });
            }
            if (
              board === this.board &&
              this.epTarget &&
              this.epTarget.r === r + dir &&
              this.epTarget.c === c + dc
            ) {
              moves.push({ fr: r, fc: c, tr: r + dir, tc: c + dc });
            }
          }
        } else if (p.k === 'n') {
          for (const [dr, dc] of [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]) {
            const nr = r + dr;
            const nc = c + dc;
            if (inBounds(nr, nc) && board[nr][nc]?.c !== side) moves.push({ fr: r, fc: c, tr: nr, tc: nc });
          }
        } else if (p.k === 'b') {
          addSlide(r, c, [[-1, -1], [-1, 1], [1, -1], [1, 1]]);
        } else if (p.k === 'r') {
          addSlide(r, c, [[-1, 0], [1, 0], [0, -1], [0, 1]]);
        } else if (p.k === 'q') {
          addSlide(r, c, [[-1, -1], [-1, 1], [1, -1], [1, 1], [-1, 0], [1, 0], [0, -1], [0, 1]]);
        } else if (p.k === 'k') {
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              if (dr === 0 && dc === 0) continue;
              const nr = r + dr;
              const nc = c + dc;
              if (inBounds(nr, nc) && board[nr][nc]?.c !== side) moves.push({ fr: r, fc: c, tr: nr, tc: nc });
            }
          }
          // Castling candidates (attack safety checked inside getLegalMoves)
          if (board === this.board) {
            const homeRow = side === 'w' ? 7 : 0;
            if (r === homeRow && c === 4) {
              const canK = side === 'w' ? this.castling.wK : this.castling.bK;
              const canQ = side === 'w' ? this.castling.wQ : this.castling.bQ;
              if (canK && !board[homeRow][5] && !board[homeRow][6] && board[homeRow][7]?.k === 'r') {
                moves.push({ fr: r, fc: c, tr: homeRow, tc: 6 });
              }
              if (canQ && !board[homeRow][3] && !board[homeRow][2] && !board[homeRow][1] && board[homeRow][0]?.k === 'r') {
                moves.push({ fr: r, fc: c, tr: homeRow, tc: 2 });
              }
            }
          }
        }
      }
    }
    return moves;
  }

  private isInCheck(board: (Piece | null)[][], side: Color): boolean {
    let kr = -1;
    let kc = -1;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if (board[r][c]?.c === side && board[r][c]?.k === 'k') {
          kr = r;
          kc = c;
        }
      }
    }
    if (kr < 0) return true;
    const opp: Color = side === 'w' ? 'b' : 'w';
    return this.pseudoMoves(board, opp).some((m) => m.tr === kr && m.tc === kc);
  }

  private cloneAndApply(board: (Piece | null)[][], m: Move): (Piece | null)[][] {
    const next = board.map((row) => row.slice());
    const p = next[m.fr][m.fc];
    if (!p) return next;
    // En passant capture clears passed pawn behind destination
    if (p.k === 'p' && m.fc !== m.tc && !next[m.tr][m.tc]) {
      next[m.fr][m.tc] = null;
    }
    // Castling slides the rook across
    if (p.k === 'k' && Math.abs(m.tc - m.fc) === 2) {
      if (m.tc === 6) {
        next[m.fr][5] = next[m.fr][7];
        next[m.fr][7] = null;
      } else if (m.tc === 2) {
        next[m.fr][3] = next[m.fr][0];
        next[m.fr][0] = null;
      }
    }
    const promo = p.k === 'p' && (m.tr === 0 || m.tr === 7) ? { c: p.c, k: 'q' as Kind } : { ...p };
    next[m.tr][m.tc] = promo;
    next[m.fr][m.fc] = null;
    return next;
  }

  private getLegalMoves(board: (Piece | null)[][], side: Color): Move[] {
    return this.pseudoMoves(board, side).filter((m) => {
      const p = board[m.fr][m.fc];
      if (p?.k === 'k' && Math.abs(m.tc - m.fc) === 2) {
        if (this.isInCheck(board, side)) return false;
        const stepC = m.tc === 6 ? 5 : 3;
        if (this.isInCheck(this.cloneAndApply(board, { fr: m.fr, fc: m.fc, tr: m.fr, tc: stepC }), side)) {
          return false;
        }
      }
      return !this.isInCheck(this.cloneAndApply(board, m), side);
    });
  }

  private evaluate(board: (Piece | null)[][]): number {
    let score = 0;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p) continue;
        const centerBonus = (3.5 - Math.abs(c - 3.5) + (3.5 - Math.abs(r - 3.5))) * 5;
        const v = VALUE[p.k] + centerBonus;
        score += p.c === 'b' ? v : -v;
      }
    }
    return score;
  }

  private pickAiMove(): Move | null {
    const legal = this.getLegalMoves(this.board, 'b');
    if (legal.length === 0) return null;
    if (this.aiDifficulty === 'easy') {
      return legal[Math.floor(Math.random() * legal.length)];
    }
    const depth = this.aiDifficulty === 'hard' ? 2 : 1;
    let bestScore = -Infinity;
    let bestMove = legal[0];
    for (const m of legal) {
      const next = this.cloneAndApply(this.board, m);
      let s = this.evaluate(next);
      if (depth >= 2) {
        const replies = this.getLegalMoves(next, 'w');
        if (replies.length === 0) {
          s = this.isInCheck(next, 'w') ? 100000 : 0;
        } else {
          let worst = Infinity;
          for (const rep of replies) {
            const val = this.evaluate(this.cloneAndApply(next, rep));
            if (val < worst) worst = val;
          }
          s = worst;
        }
      }
      if (s > bestScore) {
        bestScore = s;
        bestMove = m;
      }
    }
    return bestMove;
  }

  public applyRemoteMove(m: { fr: number; fc: number; tr: number; tc: number }) {
    if (this.mode !== 'online') return;
    this.commitMove(m, true);
  }

  private commitMove(m: Move, fromRemote = false) {
    const moving = this.board[m.fr][m.fc];
    const captured = Boolean(this.board[m.tr][m.tc]) || (moving?.k === 'p' && m.fc !== m.tc);
    this.board = this.cloneAndApply(this.board, m);
    this.moveCount++;
    // Update en passant & castling rights
    this.epTarget =
      moving?.k === 'p' && Math.abs(m.tr - m.fr) === 2
        ? { r: (m.tr + m.fr) / 2, c: m.fc }
        : null;
    if (moving?.k === 'k') {
      if (moving.c === 'w') { this.castling.wK = false; this.castling.wQ = false; }
      else { this.castling.bK = false; this.castling.bQ = false; }
    }
    if ((m.fr === 7 && m.fc === 0) || (m.tr === 7 && m.tc === 0)) this.castling.wQ = false;
    if ((m.fr === 7 && m.fc === 7) || (m.tr === 7 && m.tc === 7)) this.castling.wK = false;
    if ((m.fr === 0 && m.fc === 0) || (m.tr === 0 && m.tc === 0)) this.castling.bQ = false;
    if ((m.fr === 0 && m.fc === 7) || (m.tr === 0 && m.tc === 7)) this.castling.bK = false;
    if (!fromRemote && this.mode === 'online') {
      this.onOnlineMove?.(m);
    }
    this.selected = null;
    this.legalFromSelected = [];
    this.turn = this.turn === 'w' ? 'b' : 'w';
    this.rebuildPieces();
    this.rebuildHighlights();
    soundEngine.playPlace(captured ? 'O' : 'X');

    const nextLegal = this.getLegalMoves(this.board, this.turn);
    if (nextLegal.length === 0) {
      this.isOver = true;
      if (this.isInCheck(this.board, this.turn)) {
        const winSide = this.turn === 'w' ? 'b' : 'w';
        this.winnerColor = winSide;
        this.winnerText = winSide === 'w' ? 'CHECKMATE! WHITE WINS!' : 'CHECKMATE! BLACK WINS!';
        if (winSide === 'w') soundEngine.playWin();
      } else {
        this.winnerColor = 'draw';
        this.winnerText = 'STALEMATE — DRAW!';
      }
      this.emitState();
      return;
    }

    this.emitState();
    if (this.mode === 'vs-ai' && this.turn === 'b' && !this.isOver) {
      this.isAiThinking = true;
      this.emitState();
      setTimeout(() => {
        this.isAiThinking = false;
        const aiM = this.pickAiMove();
        if (aiM) this.commitMove(aiM);
      }, 320);
    }
  }

  protected update(_delta: number): void {}

  protected onGamePointerDown(e: PointerEvent): void {
    this.downPos = { x: e.clientX, y: e.clientY };
  }

  protected onGamePointerMove(_e: PointerEvent): void {}

  protected onGamePointerUp(e: PointerEvent): void {
    const moved = Math.hypot(e.clientX - this.downPos.x, e.clientY - this.downPos.y);
    if (moved > 8 || this.isOver || this.isAiThinking) return;
    if (this.mode === 'online' && this.turn !== this.localSide) return;

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.squares, false);
    if (hits.length === 0) return;

    const { r, c } = hits[0].object.userData as { r: number; c: number };
    const matched = this.legalFromSelected.find((m) => m.tr === r && m.tc === c);
    if (matched) {
      this.commitMove(matched);
      return;
    }

    const clickedPiece = this.board[r][c];
    if (clickedPiece && clickedPiece.c === this.turn) {
      this.selected = { r, c };
      this.legalFromSelected = this.getLegalMoves(this.board, this.turn).filter((m) => m.fr === r && m.fc === c);
      this.rebuildHighlights();
      soundEngine.playHover();
    } else {
      this.selected = null;
      this.legalFromSelected = [];
      this.rebuildHighlights();
    }
  }

  private emitState() {
    const inCheck = !this.isOver && this.isInCheck(this.board, this.turn);
    this.onArcadeUpdate?.({
      gameId: 'chess-3d',
      headline: this.isOver
        ? this.winnerText || 'Game Over'
        : this.isAiThinking
        ? 'AI Black is thinking...'
        : this.mode === 'online'
        ? `${this.turn === 'w' ? 'White' : 'Black'} to Move (${this.turn === this.localSide ? 'Your Turn' : "Friend's Turn"})${inCheck ? ' • CHECK!' : ''}`
        : `${this.turn === 'w' ? 'White' : 'Black'} to Move${inCheck ? ' • CHECK!' : ''}`,
      subline: 'Click a piece to see green legal moves. Drag background to orbit.',
      scorePrimary: Math.ceil(this.moveCount / 2),
      scoreSecondary: this.getLegalMoves(this.board, this.turn).length,
      scoreLabelPrimary: 'Turn #',
      scoreLabelSecondary: 'Legal Moves',
      isGameOver: this.isOver,
      winnerText: this.winnerText,
      submitScoreValue:
        this.winnerColor === (this.mode === 'online' ? this.localSide : 'w')
          ? Math.max(200, 750 - this.moveCount * 6)
          : 0,
      controlsHint: 'Click Piece -> Click Highlighted Square • Drag to Orbit 3D Board',
      supportsDifficulty: true,
      supportsTwoPlayer: true,
      supportsOnline: true,
    });
  }
}
