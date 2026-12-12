// The expedition map: two floors of branching columns. Floor 1 ends at an
// elite gate; clearing it descends to floor 2, which ends at the Ashen King.
// A node has a type (battle / elite / trial / rest / treasure / event / boss), a
// column and row, and links to the next column's nodes. The player may only
// step to a node linked from the one they stand on.
import { MAP_LEFT, MAP_RIGHT, MAP_TOP, MAP_BOTTOM } from './config.js';

// Column layout per floor: each entry lists the node types in that column.
// Both floors run 8 rooms (16 total): battles and choices, an elite, a
// trial room (a harder affixed variant guarding a sigil), treasure and
// campfires to feed the build, then the gate elite / the King.
export const FLOOR_COLUMNS = {
  1: [
    ['battle'],
    ['battle', 'event'],
    ['elite', 'rest'],
    ['battle', 'treasure'],
    ['trial', 'rest'],
    ['battle', 'event'],
    ['treasure', 'rest'],
    ['elite'],
  ],
  2: [
    ['battle'],
    ['battle', 'event'],
    ['elite', 'rest'],
    ['battle', 'treasure'],
    ['trial', 'rest'],
    ['battle', 'event'],
    ['elite', 'rest'],
    ['boss'],
  ],
};

export const TOTAL_ROOMS = FLOOR_COLUMNS[1].length + FLOOR_COLUMNS[2].length;

export const NODE_LABELS = {
  battle: 'Battle',
  elite: 'Elite',
  trial: 'Trial',
  rest: 'Rest',
  treasure: 'Treasure',
  event: 'Event',
  boss: 'Boss',
};

export const NODE_GLYPHS = {
  battle: '⚔',
  elite: '💀',
  trial: '⚜',
  rest: '🔥',
  treasure: '💎',
  event: '?',
  boss: '👑',
};

export function generateMap(rng, floor = 1) {
  const layout = FLOOR_COLUMNS[floor] || FLOOR_COLUMNS[1];
  const columns = layout.map((types, col) => types.map((type, row) => ({
    id: `f${floor}c${col}r${row}`,
    col, row, type,
    x: 0, y: 0,
    links: [],
    visited: false,
    cleared: false,
  })));
  // Screen positions: columns spread left to right, rows spread top to bottom.
  const nCols = columns.length;
  columns.forEach((colNodes, col) => {
    colNodes.forEach((node) => {
      node.x = MAP_LEFT + ((MAP_RIGHT - MAP_LEFT) * col) / (nCols - 1);
      const n = colNodes.length;
      node.y = n === 1 ? (MAP_TOP + MAP_BOTTOM) / 2 : MAP_TOP + ((MAP_BOTTOM - MAP_TOP) * node.row) / (n - 1);
    });
  });
  // Links: each node links to one or two nodes in the next column.
  for (let col = 0; col < columns.length - 1; col += 1) {
    const next = columns[col + 1];
    for (const node of columns[col]) {
      if (next.length === 1) node.links = [next[0].id];
      else {
        // Prefer the row nearest to this node's row, sometimes both.
        const near = [...next].sort((a, b) => Math.abs(a.row - node.row) - Math.abs(b.row - node.row));
        node.links = [near[0].id];
        if (rng.next() < 0.45) node.links.push(near[1].id);
      }
    }
  }
  return { floor, columns, currentId: null, currentCol: -1 };
}

/** Nodes the player may step to next. */
export function availableNodes(map) {
  if (map.currentId === null) return map.columns[0];
  const current = findNode(map, map.currentId);
  if (!current) return [];
  return current.links.map((id) => findNode(map, id)).filter(Boolean);
}

export function findNode(map, id) {
  for (const col of map.columns) for (const node of col) if (node.id === id) return node;
  return null;
}

/** True when the node is the last column of floor 1 (the gate down). */
export function isGateNode(map, node) {
  return map.floor === 1 && node.col === map.columns.length - 1;
}
