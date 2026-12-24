const obstacles = new Array(); const _unusedObstacles = new Array(
  { gx: 6, gy: 7, type: "pillar" }, { gx: 13, gy: 7, type: "pillar" },
  { gx: 6, gy: 13, type: "pillar" }, { gx: 13, gy: 13, type: "pillar" },
  { gx: 3, gy: 5, type: "crate" }, { gx: 16, gy: 5, type: "crate" },
  { gx: 9, gy: 10, type: "crate" }, { gx: 10, gy: 10, type: "crate" }
);

function hasObstacle(gx, gy) {
  for (let i = 0; i < obstacles.length; i++) {
    if (obstacles.at(i).gx === gx && obstacles.at(i).gy === gy) return true;
  }
  return false;
}

function findPathAStar(sx, sy, ex, ey, ignoreEnemy, allowEndOcc) {
  if (sx === ex && sy === ey) return new Array();
  const open = new Array({ x: sx, y: sy, g: 0, f: Math.abs(ex - sx) + Math.abs(ey - sy), p: null });
  const closed = new Set();
  const dirs = new Array({dx:0,dy:1,c:1},{dx:-1,dy:0,c:1},{dx:1,dy:0,c:1},{dx:0,dy:-1,c:1},{dx:-1,dy:1,c:1.4},{dx:-1,dy:-1,c:1.4},{dx:1,dy:-1,c:1.4},{dx:1,dy:1,c:1.4});
  const best=new Map([[sx+","+sy,0]]);
  while (open.length > 0) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) { if (open.at(i).f < open.at(bi).f) bi = i; }
    const cur = open.splice(bi, 1).at(0);
    const key = cur.x + "," + cur.y;
    if (closed.has(key)) continue;
    closed.add(key);
    if (cur.x === ex && cur.y === ey) {
      const res = new Array();
      let node = cur;
      while (node.p) { res.unshift({ x: node.x, y: node.y }); node = node.p; }
      return res;
    }
    for (let d = 0; d < dirs.length; d++) {
      const dir = dirs.at(d), nx = cur.x + dir.dx, ny = cur.y + dir.dy;
      if (closed.has(nx + "," + ny) || isBlocked(nx, ny)) continue;
      if (dir.dx !== 0 && dir.dy !== 0 && (isBlocked(cur.x + dir.dx, cur.y) || isBlocked(cur.x, cur.y + dir.dy))) continue;
      if (!(nx === ex && ny === ey) || !allowEndOcc) {
        if (getEnemyAt(nx, ny, ignoreEnemy) || (ignoreEnemy !== null && nx === hero.gx && ny === hero.gy)) continue;
      }
      const ng = cur.g + dir.c;
      if(ng >= (best.get(nx+","+ny) ?? Infinity))continue;
      best.set(nx+","+ny,ng);
      open.push({ x: nx, y: ny, g: ng, f: ng + Math.max(Math.abs(ex - nx), Math.abs(ey - ny)), p: cur });
    }
  }
  return new Array();
}

function drawAllObstacles() {
  for (let i = 0; i < obstacles.length; i++) {
    const ob = obstacles.at(i), bx = OX + ob.gx * TILE_SIZE, by = OY + ob.gy * TILE_SIZE;
    if (ob.type === "pillar") {
      ctx.fillStyle = "rgba(0,0,0,0.45)"; ctx.fillRect(bx + 2, by + 6, TILE_SIZE - 4, TILE_SIZE - 4);
      const h = Math.round(TILE_SIZE * 1.55), topY = by + TILE_SIZE - h;
      ctx.fillStyle = "#525866"; ctx.fillRect(bx + 5, topY + 6, TILE_SIZE - 10, h - 10);
      ctx.fillStyle = "#6c7385"; ctx.fillRect(bx + 7, topY + 6, 8, h - 10);
      ctx.fillStyle = "#3c414d"; ctx.fillRect(bx + 2, topY, TILE_SIZE - 4, 8); ctx.fillRect(bx + 2, by + TILE_SIZE - 8, TILE_SIZE - 4, 8);
      ctx.strokeStyle = "#1d2026"; ctx.lineWidth = 2; ctx.strokeRect(bx + 2, topY, TILE_SIZE - 4, h);
    } else {
      ctx.fillStyle = "rgba(0,0,0,0.4)"; ctx.fillRect(bx + 3, by + 6, TILE_SIZE - 4, TILE_SIZE - 4);
      ctx.fillStyle = "#7a4e2d"; ctx.fillRect(bx + 4, by + 2, TILE_SIZE - 8, TILE_SIZE - 6);
      ctx.strokeStyle = "#3b2312"; ctx.lineWidth = 2; ctx.strokeRect(bx + 4, by + 2, TILE_SIZE - 8, TILE_SIZE - 6);
    }
  }
}
