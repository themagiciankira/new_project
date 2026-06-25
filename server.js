const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const crypto = require('crypto');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' }
});

const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (_req, res) => res.json({ ok: true, game: 'co-12-con-giap-long-mach' }));

const WIDTH = 11;
const HEIGHT = 13;

const PIECE_TYPES = {
  rat:     { code: 'TI',    name: 'Tí',    animal: 'Chuột', rank: 1,  emoji: '🐭' },
  cat:     { code: 'MEO',   name: 'Mẹo',   animal: 'Mèo',   rank: 2,  emoji: '🐱' },
  rooster: { code: 'DAU',   name: 'Dậu',   animal: 'Gà',    rank: 3,  emoji: '🐓' },
  snake:   { code: 'TIJ',   name: 'Tị',    animal: 'Rắn',   rank: 4,  emoji: '🐍' },
  monkey:  { code: 'THAN',  name: 'Thân',  animal: 'Khỉ',   rank: 5,  emoji: '🐒' },
  dog:     { code: 'TUAT',  name: 'Tuất',  animal: 'Chó',   rank: 6,  emoji: '🐶' },
  goat:    { code: 'MUI',   name: 'Mùi',   animal: 'Dê',    rank: 7,  emoji: '🐐' },
  horse:   { code: 'NGO',   name: 'Ngọ',   animal: 'Ngựa',  rank: 8,  emoji: '🐴' },
  ox:      { code: 'SUU',   name: 'Sửu',   animal: 'Trâu',  rank: 9,  emoji: '🐃' },
  tiger:   { code: 'DAN',   name: 'Dần',   animal: 'Hổ',    rank: 10, emoji: '🐯' },
  pig:     { code: 'HOI',   name: 'Hợi',   animal: 'Heo',   rank: 11, emoji: '🐷' },
  dragon:  { code: 'THIN',  name: 'Thìn',  animal: 'Rồng',  rank: 12, emoji: '🐉' }
};

const TYPE_ORDER = ['rat','cat','rooster','snake','monkey','dog','goat','horse','ox','tiger','pig','dragon'];

const DENS = {
  blue: { x: 5, y: 0 },
  red: { x: 5, y: 12 }
};

const TRAPS = {
  blue: [{ x: 4, y: 1 }, { x: 5, y: 1 }, { x: 6, y: 1 }, { x: 5, y: 2 }],
  red: [{ x: 4, y: 11 }, { x: 5, y: 11 }, { x: 6, y: 11 }, { x: 5, y: 10 }]
};

const BRIDGES = new Set(['5,5','5,6','5,7']);
const LONG_MACH = new Set(['5,4','5,8','2,6','8,6']);
const MOUNTAINS = new Set(['2,3','8,3','2,9','8,9','1,4','9,8']);
const FORESTS = new Set([
  '0,2','1,2','0,3','1,3','0,4','1,4',
  '9,2','10,2','9,3','10,3','9,4','10,4',
  '0,8','1,8','0,9','1,9','0,10','1,10',
  '9,8','10,8','9,9','10,9','9,10','10,10'
]);

function key(x, y) { return `${x},${y}`; }
function same(a, b) { return a && b && a.x === b.x && a.y === b.y; }
function inside(x, y) { return x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT; }
function opponent(side) { return side === 'red' ? 'blue' : 'red'; }
function sideName(side) { return side === 'red' ? 'Đỏ' : side === 'blue' ? 'Xanh' : 'Khán giả'; }

function isBridge(x, y) { return BRIDGES.has(key(x, y)); }
function isLongMach(x, y) { return LONG_MACH.has(key(x, y)); }
function isMountain(x, y) { return MOUNTAINS.has(key(x, y)); }
function isForest(x, y) { return FORESTS.has(key(x, y)); }

function isWater(x, y) {
  if (!inside(x, y)) return false;
  if (isBridge(x, y) || isLongMach(x, y)) return false;
  return y >= 5 && y <= 7 && x !== 5;
}

function isDen(side, x, y) { return same(DENS[side], { x, y }); }

function trapOwner(x, y) {
  for (const side of ['red','blue']) {
    if (TRAPS[side].some(p => same(p, { x, y }))) return side;
  }
  return null;
}

function terrainAt(x, y) {
  if (isDen('red', x, y)) return 'red-den';
  if (isDen('blue', x, y)) return 'blue-den';
  const owner = trapOwner(x, y);
  if (owner) return `${owner}-trap`;
  if (isBridge(x, y)) return 'bridge';
  if (isLongMach(x, y)) return 'long-mach';
  if (isWater(x, y)) return 'water';
  if (isMountain(x, y)) return 'mountain';
  if (isForest(x, y)) return 'forest';
  return 'land';
}

function createPiece(type, side, x, y) {
  const p = PIECE_TYPES[type];
  return {
    id: `${side}-${type}`,
    side,
    type,
    code: p.code,
    name: p.name,
    animal: p.animal,
    rank: p.rank,
    emoji: p.emoji,
    x,
    y
  };
}

function createInitialPieces() {
  const blueLayout = [
    ['rat', 0, 0], ['ox', 2, 0], ['tiger', 4, 0], ['dragon', 6, 0], ['pig', 10, 0],
    ['cat', 1, 1], ['snake', 3, 1], ['horse', 5, 1], ['goat', 7, 1], ['monkey', 9, 1],
    ['rooster', 2, 2], ['dog', 8, 2]
  ];

  const pieces = [];
  for (const [type, x, y] of blueLayout) {
    pieces.push(createPiece(type, 'blue', x, y));
    pieces.push(createPiece(type, 'red', 10 - x, 12 - y));
  }
  return pieces;
}

function createGame() {
  const game = {
    width: WIDTH,
    height: HEIGHT,
    terrain: buildTerrainPayload(),
    pieces: createInitialPieces(),
    turn: 'red',
    qi: { red: 0, blue: 0 },
    fortify: null,
    stunned: {},
    winner: null,
    winReason: '',
    lastMove: null,
    logs: [
      'Ván mới bắt đầu. Đỏ đi trước.',
      'Luật đặc biệt: Thìn mạnh nhất, nhưng Tí từ Sông có thể khắc Thìn.'
    ],
    moveNo: 1
  };
  return game;
}

function buildTerrainPayload() {
  const cells = [];
  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      cells.push({ x, y, terrain: terrainAt(x, y) });
    }
  }
  return { dens: DENS, traps: TRAPS, cells, longMach: [...LONG_MACH], bridges: [...BRIDGES] };
}

function getPieceAt(game, x, y) {
  return game.pieces.find(p => p.x === x && p.y === y) || null;
}

function getPieceById(game, id) {
  return game.pieces.find(p => p.id === id) || null;
}

function isAdjacent(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
}

function adjacentEnemyRooster(game, piece) {
  return game.pieces.some(p => p.side !== piece.side && p.type === 'rooster' && isAdjacent(p, piece));
}

function isStunned(game, piece) {
  return Boolean(game.stunned[piece.id]);
}

function alliesAdjacent(game, piece, type) {
  return game.pieces.some(p => p.side === piece.side && p.type === type && p.id !== piece.id && isAdjacent(p, piece));
}

function nearOwnDen(piece) {
  const den = DENS[piece.side];
  return Math.abs(piece.x - den.x) + Math.abs(piece.y - den.y) <= 2;
}

function baseDefenseRank(game, defender) {
  if (trapOwner(defender.x, defender.y) === opponent(defender.side)) return 0;

  let r = defender.rank;

  if (defender.type === 'ox' && isMountain(defender.x, defender.y)) r += 2;
  if (defender.type === 'dog' && nearOwnDen(defender)) r += 3;
  if (alliesAdjacent(game, defender, 'goat')) r += 1;
  if (game.fortify && game.fortify.pieceId === defender.id) r += 2;

  return r;
}

function attackRank(game, attacker, fromX, fromY, toX, toY) {
  let r = attacker.rank;
  if (attacker.type === 'tiger' && isForest(fromX, fromY)) r += 1;
  if (attacker.type === 'cat' && isForest(fromX, fromY) && !isForest(toX, toY)) r += 3;
  return r;
}

function canEnter(piece, x, y) {
  if (!inside(x, y)) return false;
  if (isDen(piece.side, x, y)) return false;

  if (isWater(x, y) && piece.type !== 'rat' && piece.type !== 'snake') return false;
  if (piece.type === 'dragon' && isWater(x, y)) return false;
  if (piece.type === 'pig' && isWater(x, y)) return false;

  return true;
}

function canCapture(game, attacker, defender, fromX, fromY, toX, toY) {
  if (!defender) return true;
  if (attacker.side === defender.side) return false;

  if (attacker.type === 'dog' && trapOwner(defender.x, defender.y) === attacker.side) return true;

  if (attacker.type === 'rat' && defender.type === 'dragon') {
    return isWater(fromX, fromY) || trapOwner(defender.x, defender.y) === attacker.side;
  }

  if (attacker.type === 'dragon' && defender.type === 'rat' && isWater(defender.x, defender.y)) {
    return false;
  }

  if (attacker.type === 'pig' && defender.type === 'rat') return false;

  const ar = attackRank(game, attacker, fromX, fromY, toX, toY);
  const dr = baseDefenseRank(game, defender);
  return ar >= dr;
}

function pathClear(game, cells) {
  return cells.every(pos => !getPieceAt(game, pos.x, pos.y));
}

function pathBlockedByRiverGuard(game, cells) {
  return cells.some(pos => {
    const p = getPieceAt(game, pos.x, pos.y);
    return p && (p.type === 'rat' || p.type === 'snake');
  });
}

function addMoveIfLegal(game, piece, moves, x, y, meta = {}) {
  if (!canEnter(piece, x, y)) return;
  const defender = getPieceAt(game, x, y);
  if (!canCapture(game, piece, defender, piece.x, piece.y, x, y)) return;
  moves.push({ x, y, ...meta });
}

function legalMovesFor(game, piece) {
  if (!piece || game.winner) return [];
  if (isStunned(game, piece)) return [];

  const moves = [];
  const dirs = [{dx:1,dy:0},{dx:-1,dy:0},{dx:0,dy:1},{dx:0,dy:-1}];
  const specialLocked = adjacentEnemyRooster(game, piece);

  for (const d of dirs) {
    const nx = piece.x + d.dx;
    const ny = piece.y + d.dy;
    addMoveIfLegal(game, piece, moves, nx, ny, { kind: 'walk' });
  }

  if (specialLocked) return uniqueMoves(moves);

  // Mẹo: phục kích trong rừng, được đi chéo 1 ô khi đang ở rừng.
  if (piece.type === 'cat' && isForest(piece.x, piece.y)) {
    for (const d of [{dx:1,dy:1},{dx:1,dy:-1},{dx:-1,dy:1},{dx:-1,dy:-1}]) {
      addMoveIfLegal(game, piece, moves, piece.x + d.dx, piece.y + d.dy, { kind: 'cat-diagonal' });
    }
  }

  // Tị: trong sông được trườn tối đa 2 ô theo đường thẳng.
  if (piece.type === 'snake' && isWater(piece.x, piece.y)) {
    for (const d of dirs) {
      const cells = [];
      for (let step = 1; step <= 2; step += 1) {
        const nx = piece.x + d.dx * step;
        const ny = piece.y + d.dy * step;
        if (!inside(nx, ny)) break;
        if (!isWater(nx, ny)) break;
        cells.push({ x: nx, y: ny });
        const blockedBefore = cells.slice(0, -1);
        if (!pathClear(game, blockedBefore)) break;
        addMoveIfLegal(game, piece, moves, nx, ny, { kind: 'snake-swim' });
        if (getPieceAt(game, nx, ny)) break;
      }
    }
  }

  // Dần: nhảy qua sông như Hổ trong Jungle Chess.
  if (piece.type === 'tiger') {
    for (const d of dirs) {
      let nx = piece.x + d.dx;
      let ny = piece.y + d.dy;
      if (!inside(nx, ny) || !isWater(nx, ny)) continue;
      const riverPath = [];
      while (inside(nx, ny) && isWater(nx, ny)) {
        riverPath.push({ x: nx, y: ny });
        nx += d.dx;
        ny += d.dy;
      }
      if (!inside(nx, ny)) continue;
      if (pathBlockedByRiverGuard(game, riverPath)) continue;
      addMoveIfLegal(game, piece, moves, nx, ny, { kind: 'tiger-leap' });
    }
  }

  // Ngọ: phi nước đại 2 ô nếu ô giữa trống, không phi xuyên nước trừ qua cầu.
  if (piece.type === 'horse') {
    for (const d of dirs) {
      const mid = { x: piece.x + d.dx, y: piece.y + d.dy };
      const dst = { x: piece.x + 2*d.dx, y: piece.y + 2*d.dy };
      if (!inside(dst.x, dst.y) || getPieceAt(game, mid.x, mid.y)) continue;
      if (isWater(mid.x, mid.y) || isWater(dst.x, dst.y)) continue;
      addMoveIfLegal(game, piece, moves, dst.x, dst.y, { kind: 'horse-gallop' });
    }
  }

  // Thân: nhảy qua đúng một quân.
  if (piece.type === 'monkey') {
    for (const d of dirs) {
      const mid = { x: piece.x + d.dx, y: piece.y + d.dy };
      const dst = { x: piece.x + 2*d.dx, y: piece.y + 2*d.dy };
      if (!inside(dst.x, dst.y) || !getPieceAt(game, mid.x, mid.y)) continue;
      addMoveIfLegal(game, piece, moves, dst.x, dst.y, { kind: 'monkey-vault' });
    }
  }

  // Thìn: mạnh nhất, được lướt 2 ô trên đất nếu ô giữa trống.
  if (piece.type === 'dragon') {
    for (const d of dirs) {
      const mid = { x: piece.x + d.dx, y: piece.y + d.dy };
      const dst = { x: piece.x + 2*d.dx, y: piece.y + 2*d.dy };
      if (!inside(dst.x, dst.y) || getPieceAt(game, mid.x, mid.y)) continue;
      if (isWater(mid.x, mid.y) || isWater(dst.x, dst.y)) continue;
      addMoveIfLegal(game, piece, moves, dst.x, dst.y, { kind: 'dragon-glide' });
    }
  }

  return uniqueMoves(moves);
}

function uniqueMoves(moves) {
  const seen = new Set();
  return moves.filter(m => {
    const k = key(m.x, m.y);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function legalMovesForSide(game, side) {
  return game.pieces
    .filter(p => p.side === side)
    .flatMap(p => legalMovesFor(game, p).map(m => ({ pieceId: p.id, ...m })));
}

function hasPieceOnLongMach(game, side) {
  return game.pieces.some(p => p.side === side && isLongMach(p.x, p.y));
}

function grantQiForTurn(game, side) {
  if (hasPieceOnLongMach(game, side)) {
    const before = game.qi[side] || 0;
    game.qi[side] = Math.min(3, before + 1);
    if (game.qi[side] > before) {
      game.logs.unshift(`${sideName(side)} nhận +1 Linh Khí từ Long Mạch. (${game.qi[side]}/3)`);
    }
  }
}

function clearExpiredEffectsAfterMove(game, sideThatMoved) {
  if (game.fortify && game.fortify.side !== sideThatMoved) {
    game.logs.unshift(`Hiệu ứng Cố thủ của ${sideName(game.fortify.side)} đã hết.`);
    game.fortify = null;
  }

  for (const [pieceId, data] of Object.entries(game.stunned)) {
    if (data.expiresAfterSide === sideThatMoved) {
      delete game.stunned[pieceId];
    }
  }
}

function switchTurn(game, sideThatMoved) {
  clearExpiredEffectsAfterMove(game, sideThatMoved);
  game.turn = opponent(sideThatMoved);
  grantQiForTurn(game, game.turn);

  if (!game.winner && legalMovesForSide(game, game.turn).length === 0) {
    game.winner = sideThatMoved;
    game.winReason = `${sideName(game.turn)} không còn nước đi hợp lệ.`;
    game.logs.unshift(`${sideName(sideThatMoved)} thắng! ${game.winReason}`);
  }
}

function movePiece(game, side, pieceId, to) {
  if (game.winner) throw new Error('Ván đấu đã kết thúc.');
  if (game.turn !== side) throw new Error(`Chưa tới lượt ${sideName(side)}.`);
  const piece = getPieceById(game, pieceId);
  if (!piece || piece.side !== side) throw new Error('Không thể điều khiển quân này.');
  if (isStunned(game, piece)) throw new Error(`${piece.name} đang bị Long Uy làm tê liệt.`);

  const moves = legalMovesFor(game, piece);
  const move = moves.find(m => m.x === to.x && m.y === to.y);
  if (!move) throw new Error('Nước đi không hợp lệ.');

  const from = { x: piece.x, y: piece.y };
  const defender = getPieceAt(game, to.x, to.y);
  const captureText = defender ? ` ăn ${defender.name}` : '';
  if (defender) {
    game.pieces = game.pieces.filter(p => p.id !== defender.id);
  }

  piece.x = to.x;
  piece.y = to.y;
  game.lastMove = { pieceId: piece.id, from, to: { x: to.x, y: to.y }, kind: move.kind, capture: defender ? defender.id : null };

  game.logs.unshift(`${game.moveNo}. ${sideName(side)}: ${piece.name} ${coord(from)} → ${coord(to)}${captureText}.`);
  game.moveNo += 1;

  if (isDen(opponent(side), piece.x, piece.y)) {
    game.winner = side;
    game.winReason = `${piece.name} vào Đền đối phương.`;
    game.logs.unshift(`${sideName(side)} thắng! ${game.winReason}`);
    return;
  }

  if (defender && defender.type === 'dragon') {
    game.winner = side;
    game.winReason = `ăn được Thìn của đối phương.`;
    game.logs.unshift(`${sideName(side)} thắng! ${game.winReason}`);
    return;
  }

  switchTurn(game, side);
}

function activateSkill(game, side, skill, pieceId) {
  if (game.winner) throw new Error('Ván đấu đã kết thúc.');
  if (game.turn !== side) throw new Error(`Chưa tới lượt ${sideName(side)}.`);

  if (skill === 'fortify') {
    if ((game.qi[side] || 0) < 2) throw new Error('Không đủ 2 Linh Khí.');
    const piece = getPieceById(game, pieceId);
    if (!piece || piece.side !== side) throw new Error('Hãy chọn quân của mình để Cố thủ.');
    if (adjacentEnemyRooster(game, piece)) throw new Error('Dậu đối phương đang khóa kỹ năng của quân này.');
    game.qi[side] -= 2;
    game.fortify = { side, pieceId };
    game.logs.unshift(`${sideName(side)} dùng Cố thủ lên ${piece.name}: +2 phòng thủ đến sau lượt địch.`);
    return;
  }

  if (skill === 'longUy') {
    if ((game.qi[side] || 0) < 3) throw new Error('Không đủ 3 Linh Khí.');
    const dragon = getPieceById(game, pieceId);
    if (!dragon || dragon.side !== side || dragon.type !== 'dragon') throw new Error('Long Uy chỉ dùng được với Thìn.');
    if (adjacentEnemyRooster(game, dragon)) throw new Error('Dậu đối phương đang khóa kỹ năng của Thìn.');

    const targets = game.pieces.filter(p => p.side !== side && isAdjacent(p, dragon));
    if (!targets.length) throw new Error('Không có quân địch kề bên Thìn.');

    game.qi[side] -= 3;
    for (const t of targets) {
      game.stunned[t.id] = { by: dragon.id, expiresAfterSide: opponent(side) };
    }
    game.logs.unshift(`${sideName(side)} dùng Long Uy: ${targets.map(t => t.name).join(', ')} bị tê liệt 1 lượt.`);
    switchTurn(game, side);
    return;
  }

  throw new Error('Kỹ năng không hợp lệ.');
}

function coord(pos) {
  const letters = 'ABCDEFGHIJK';
  return `${letters[pos.x]}${pos.y + 1}`;
}

const rooms = new Map();

function randomRoomCode() {
  let code = '';
  do {
    code = crypto.randomBytes(3).toString('hex').toUpperCase();
  } while (rooms.has(code));
  return code;
}

function publicRoom(room) {
  return {
    code: room.code,
    names: room.names,
    players: {
      red: Boolean(room.players.red),
      blue: Boolean(room.players.blue)
    },
    game: room.game
  };
}

function leaveRoom(socket) {
  const code = socket.data.roomCode;
  const side = socket.data.side;
  if (!code || !rooms.has(code)) return;
  const room = rooms.get(code);

  if (side === 'red' && room.players.red === socket.id) {
    room.players.red = null;
    room.names.red = '';
  }
  if (side === 'blue' && room.players.blue === socket.id) {
    room.players.blue = null;
    room.names.blue = '';
  }

  socket.leave(code);
  io.to(code).emit('room:update', publicRoom(room));

  const hasHumans = room.players.red || room.players.blue || io.sockets.adapter.rooms.get(code)?.size;
  if (!hasHumans) rooms.delete(code);
}

io.on('connection', socket => {
  socket.on('room:join', ({ roomCode, name } = {}, ack) => {
    try {
      let code = String(roomCode || '').trim().toUpperCase();
      if (!code) code = randomRoomCode();

      if (!rooms.has(code)) {
        rooms.set(code, {
          code,
          players: { red: null, blue: null },
          names: { red: '', blue: '' },
          game: createGame()
        });
      }

      leaveRoom(socket);

      const room = rooms.get(code);
      let side = 'spectator';
      if (!room.players.red) {
        side = 'red';
        room.players.red = socket.id;
        room.names.red = String(name || 'Đỏ').slice(0, 24);
      } else if (!room.players.blue) {
        side = 'blue';
        room.players.blue = socket.id;
        room.names.blue = String(name || 'Xanh').slice(0, 24);
      }

      socket.data.roomCode = code;
      socket.data.side = side;
      socket.join(code);

      ack?.({ ok: true, side, room: publicRoom(room) });
      io.to(code).emit('room:update', publicRoom(room));
    } catch (err) {
      ack?.({ ok: false, error: err.message });
    }
  });

  socket.on('game:move', ({ pieceId, to } = {}, ack) => {
    const code = socket.data.roomCode;
    const side = socket.data.side;
    try {
      if (!code || !rooms.has(code)) throw new Error('Bạn chưa vào phòng.');
      if (side !== 'red' && side !== 'blue') throw new Error('Khán giả không thể đi quân.');
      const room = rooms.get(code);
      movePiece(room.game, side, pieceId, to);
      io.to(code).emit('room:update', publicRoom(room));
      ack?.({ ok: true });
    } catch (err) {
      ack?.({ ok: false, error: err.message });
    }
  });

  socket.on('game:skill', ({ skill, pieceId } = {}, ack) => {
    const code = socket.data.roomCode;
    const side = socket.data.side;
    try {
      if (!code || !rooms.has(code)) throw new Error('Bạn chưa vào phòng.');
      if (side !== 'red' && side !== 'blue') throw new Error('Khán giả không thể dùng kỹ năng.');
      const room = rooms.get(code);
      activateSkill(room.game, side, skill, pieceId);
      io.to(code).emit('room:update', publicRoom(room));
      ack?.({ ok: true });
    } catch (err) {
      ack?.({ ok: false, error: err.message });
    }
  });

  socket.on('game:reset', (_payload, ack) => {
    const code = socket.data.roomCode;
    const side = socket.data.side;
    try {
      if (!code || !rooms.has(code)) throw new Error('Bạn chưa vào phòng.');
      if (side !== 'red' && side !== 'blue') throw new Error('Chỉ người chơi được tạo ván mới.');
      const room = rooms.get(code);
      room.game = createGame();
      io.to(code).emit('room:update', publicRoom(room));
      ack?.({ ok: true });
    } catch (err) {
      ack?.({ ok: false, error: err.message });
    }
  });

  socket.on('disconnect', () => {
    leaveRoom(socket);
  });
});

server.listen(PORT, () => {
  console.log(`Cờ 12 Con Giáp: Long Mạch Chiến running on port ${PORT}`);
});
