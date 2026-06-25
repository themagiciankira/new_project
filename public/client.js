const socket = io();

const WIDTH = 7;
const HEIGHT = 9;
const WATER = new Set([
  '1,3', '2,3', '4,3', '5,3',
  '1,4', '2,4', '4,4', '5,4',
  '1,5', '2,5', '4,5', '5,5'
]);
const DENS = {
  blue: { x: 3, y: 0 },
  red: { x: 3, y: 8 }
};
const TRAPS = {
  blue: [{ x: 2, y: 0 }, { x: 4, y: 0 }, { x: 3, y: 1 }],
  red: [{ x: 2, y: 8 }, { x: 4, y: 8 }, { x: 3, y: 7 }]
};

const els = {
  playerName: document.querySelector('#playerName'),
  roomInput: document.querySelector('#roomInput'),
  joinBtn: document.querySelector('#joinBtn'),
  gameArea: document.querySelector('#gameArea'),
  roomCode: document.querySelector('#roomCode'),
  mySide: document.querySelector('#mySide'),
  statusText: document.querySelector('#statusText'),
  playerText: document.querySelector('#playerText'),
  resetBtn: document.querySelector('#resetBtn'),
  copyLinkBtn: document.querySelector('#copyLinkBtn'),
  board: document.querySelector('#board'),
  moveLog: document.querySelector('#moveLog'),
  toast: document.querySelector('#toast')
};

let mySide = 'spectator';
let room = null;
let selectedPieceId = null;
let possibleMoves = [];
let toastTimer = null;

function key(x, y) {
  return `${x},${y}`;
}

function samePos(a, b) {
  return a && b && a.x === b.x && a.y === b.y;
}

function isWater(x, y) {
  return WATER.has(key(x, y));
}

function inside(x, y) {
  return x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT;
}

function sideName(side) {
  if (side === 'red') return 'Đỏ';
  if (side === 'blue') return 'Xanh';
  return 'Khán giả';
}

function isDen(side, x, y) {
  return samePos(DENS[side], { x, y });
}

function opponent(side) {
  return side === 'red' ? 'blue' : 'red';
}

function trapOwner(x, y) {
  for (const side of ['red', 'blue']) {
    if (TRAPS[side].some(pos => samePos(pos, { x, y }))) return side;
  }
  return null;
}

function getPieceAt(x, y) {
  if (!room) return null;
  return room.game.pieces.find(piece => piece.x === x && piece.y === y) || null;
}

function getPieceById(pieceId) {
  if (!room) return null;
  return room.game.pieces.find(piece => piece.id === pieceId) || null;
}

function effectiveRank(piece, targetX, targetY, capturerSide) {
  return trapOwner(targetX, targetY) === capturerSide ? 0 : piece.rank;
}

function canCapture(attacker, defender, toX, toY) {
  if (!defender) return true;
  if (attacker.side === defender.side) return false;

  const fromWater = isWater(attacker.x, attacker.y);
  const toWater = isWater(toX, toY);

  if (attacker.type === 'rat' && fromWater && !toWater) return false;
  if (attacker.type === 'elephant' && defender.type === 'rat') return false;
  if (attacker.type === 'rat' && defender.type === 'elephant') return true;

  return attacker.rank >= effectiveRank(defender, toX, toY, attacker.side);
}

function pathHasRat(path) {
  return path.some(pos => {
    const piece = getPieceAt(pos.x, pos.y);
    return piece && piece.type === 'rat';
  });
}

function resolveDestination(piece, dx, dy) {
  let nx = piece.x + dx;
  let ny = piece.y + dy;
  const path = [];

  if (!inside(nx, ny)) return null;

  if (isWater(nx, ny)) {
    if (piece.type === 'rat') return { x: nx, y: ny };
    if (piece.type !== 'lion' && piece.type !== 'tiger') return null;

    while (inside(nx, ny) && isWater(nx, ny)) {
      path.push({ x: nx, y: ny });
      nx += dx;
      ny += dy;
    }

    if (!inside(nx, ny)) return null;
    if (pathHasRat(path)) return null;
    return { x: nx, y: ny };
  }

  return { x: nx, y: ny };
}

function legalMovesFor(piece) {
  if (!piece) return [];
  const moves = [];
  const directions = [
    { dx: 1, dy: 0 },
    { dx: -1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: 0, dy: -1 }
  ];

  for (const dir of directions) {
    const dest = resolveDestination(piece, dir.dx, dir.dy);
    if (!dest) continue;
    if (isDen(piece.side, dest.x, dest.y)) continue;
    const defender = getPieceAt(dest.x, dest.y);
    if (!canCapture(piece, defender, dest.x, dest.y)) continue;
    moves.push(dest);
  }

  return moves;
}

function terrainClass(x, y) {
  if (isWater(x, y)) return 'water';
  if (isDen('red', x, y) || isDen('blue', x, y)) return 'den';
  if (trapOwner(x, y)) return 'trap';
  return '';
}

function terrainLabel(x, y) {
  if (isDen('red', x, y) || isDen('blue', x, y)) return 'HANG';
  if (trapOwner(x, y)) return 'BẪY';
  if (isWater(x, y)) return 'SÔNG';
  return '';
}

function isPossibleCell(x, y) {
  return possibleMoves.some(move => move.x === x && move.y === y);
}

function isLastFrom(x, y) {
  return room?.game?.lastMove && samePos(room.game.lastMove.from, { x, y });
}

function isLastTo(x, y) {
  return room?.game?.lastMove && samePos(room.game.lastMove.to, { x, y });
}

function renderBoard() {
  els.board.innerHTML = '';
  if (!room) return;

  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = `cell ${terrainClass(x, y)}`.trim();
      cell.dataset.x = x;
      cell.dataset.y = y;
      cell.setAttribute('aria-label', `Ô ${x + 1}, ${y + 1}`);

      if (isPossibleCell(x, y)) cell.classList.add('possible');
      if (isLastFrom(x, y)) cell.classList.add('last-from');
      if (isLastTo(x, y)) cell.classList.add('last-to');

      const label = terrainLabel(x, y);
      if (label) {
        const terrain = document.createElement('span');
        terrain.className = 'terrain-label';
        terrain.textContent = label;
        cell.appendChild(terrain);
      }

      const piece = getPieceAt(x, y);
      if (piece) {
        const pieceEl = document.createElement('div');
        pieceEl.className = `piece ${piece.side}`;
        pieceEl.title = `${sideName(piece.side)} - ${piece.name} bậc ${piece.rank}`;
        if (piece.id === selectedPieceId) cell.classList.add('selected');

        const emoji = document.createElement('span');
        emoji.className = 'emoji';
        emoji.textContent = piece.emoji;

        const rank = document.createElement('span');
        rank.className = 'rank';
        rank.textContent = piece.rank;

        pieceEl.appendChild(emoji);
        pieceEl.appendChild(rank);
        cell.appendChild(pieceEl);
      }

      cell.addEventListener('click', () => handleCellClick(x, y));
      els.board.appendChild(cell);
    }
  }
}

function renderStatus() {
  if (!room) return;
  const { game, names, players } = room;
  const redStatus = players.red ? names.red : 'đang chờ';
  const blueStatus = players.blue ? names.blue : 'đang chờ';

  els.roomCode.textContent = room.id;
  els.mySide.textContent = mySide === 'spectator'
    ? 'Bạn đang xem ván đấu.'
    : `Bạn là quân ${sideName(mySide)}.`;

  if (game.winner) {
    els.statusText.textContent = `${sideName(game.winner)} thắng!`;
  } else {
    els.statusText.textContent = `Tới lượt ${sideName(game.turn)}`;
  }

  els.playerText.textContent = `Đỏ: ${redStatus} · Xanh: ${blueStatus}`;

  els.moveLog.innerHTML = '';
  for (const item of game.log) {
    const li = document.createElement('li');
    li.textContent = item;
    els.moveLog.appendChild(li);
  }
}

function setRoomState(newRoom) {
  room = newRoom;
  selectedPieceId = null;
  possibleMoves = [];
  els.gameArea.classList.remove('hidden');
  renderStatus();
  renderBoard();
}

function handleCellClick(x, y) {
  if (!room) return;

  const clickedPiece = getPieceAt(x, y);
  const selectedPiece = getPieceById(selectedPieceId);

  if (selectedPiece && isPossibleCell(x, y)) {
    socket.emit('move', { pieceId: selectedPiece.id, x, y }, response => {
      if (!response?.ok && response?.reason) showToast(response.reason);
    });
    return;
  }

  if (clickedPiece) {
    if (clickedPiece.side !== mySide) {
      showToast(clickedPiece.side === opponent(mySide) ? 'Đó là quân đối phương.' : 'Bạn đang xem, không thể đi quân.');
      return;
    }
    if (room.game.turn !== mySide) {
      showToast('Chưa tới lượt của bạn.');
      return;
    }
    selectedPieceId = clickedPiece.id;
    possibleMoves = legalMovesFor(clickedPiece);
    renderBoard();
    return;
  }

  selectedPieceId = null;
  possibleMoves = [];
  renderBoard();
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.add('hidden'), 2400);
}

function roomLink() {
  const url = new URL(window.location.href);
  url.searchParams.set('room', room.id);
  return url.toString();
}

function joinRoom() {
  const roomId = els.roomInput.value.trim();
  const name = els.playerName.value.trim() || 'Người chơi';
  socket.emit('joinRoom', { roomId, name });
}

els.joinBtn.addEventListener('click', joinRoom);
els.roomInput.addEventListener('keydown', event => {
  if (event.key === 'Enter') joinRoom();
});
els.playerName.addEventListener('keydown', event => {
  if (event.key === 'Enter') joinRoom();
});

els.copyLinkBtn.addEventListener('click', async () => {
  if (!room) return;
  const link = roomLink();
  try {
    await navigator.clipboard.writeText(link);
    showToast('Đã copy link phòng.');
  } catch (_) {
    window.prompt('Copy link phòng:', link);
  }
});

els.resetBtn.addEventListener('click', () => {
  socket.emit('resetGame', null, response => {
    if (!response?.ok && response?.reason) showToast(response.reason);
  });
});

socket.on('joined', payload => {
  mySide = payload.side;
  setRoomState(payload.room);
  const url = new URL(window.location.href);
  url.searchParams.set('room', payload.room.id);
  window.history.replaceState({}, '', url.toString());
  showToast(mySide === 'spectator' ? 'Phòng đã đủ 2 người. Bạn đang xem.' : `Bạn là quân ${sideName(mySide)}.`);
});

socket.on('roomState', setRoomState);
socket.on('notice', showToast);

const params = new URLSearchParams(window.location.search);
const roomFromUrl = params.get('room');
if (roomFromUrl) {
  els.roomInput.value = roomFromUrl;
}
