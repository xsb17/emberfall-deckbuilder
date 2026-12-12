// The expedition map: one act of branching columns that ends at the boss.
// A node has a type (battle / elite / rest / treasure / event / boss), a column
// and row, and links to the next column's nodes. The player may only step to a
// node linked from the one they stand on.
import { MAP_LEFT, MAP_RIGHT, MAP_TOP, MAP_BOTTOM } from './config.js';

// Column layout: each entry lists the node types in that column. Six rooms on a road:
// the road opens with a battle, then forces a choice — elite for a relic or
// rest — then battle or treasure, rest or event, one last elite, and the boss.
const COLUMNS = [
  ['battle'],
  ['elite', 'rest'],
  ['battle', 'treasure'],
  ['rest', 'event'],
  ['elite'],
  ['boss'],
];

export const NODE_LABELS = {
  battle: 'Battle',
  elite: 'Elite',
  rest: 'Rest',
  treasure: 'Treasure',
  event: 'Event',
  boss: 'Boss',
};

export const NODE_GLYPHS = {
  battle: '⚔',
  elite: '💀',
  rest: '🔥',
  treasure: '💎',
  event: '?',
  boss: '👑',
};

export function generateMap(rng) {
  const columns = COLUMNS.map((types, col) => types.map((type, row) => ({
    id: `c${col}r${row}`,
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
  return { columns, currentId: null, currentCol: -1 };
}

/** Nodes the player may step to next. */
export function availableNodes(map) {
  if (map.currentId === null) return map.columns[0];
  const current = findNode(map, map.currentId);
  return current.links.map((id) => findNode(map, id)).filter(Boolean);
}

export function findNode(map, id) {
  for (const col of map.columns) for (const node of col) if (node.id === id) return node;
  return null;
}

export function mapProgress(map) {
  // A road visits one room per column, so progress is out of the column
  // count (6 rooms), not out of every node drawn on the map.
  const total = map.columns.length;
  const done = map.columns.flat().filter((n) => n.cleared).length;
  return { done, total };
}
