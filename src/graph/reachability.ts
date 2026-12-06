import { FOYER_NODE, type Graph, type World } from './connections'

/** CONN-9: BFS from the Foyer over the links of one world. */
export function reachableFromFoyer(graph: Graph, world: World): Set<number> {
  const adj = graph.adjacency[world]
  const seen = new Set<number>([FOYER_NODE])
  const queue = [FOYER_NODE]
  while (queue.length > 0) {
    const n = queue.shift()!
    for (const m of adj[n]!) {
      if (!seen.has(m)) {
        seen.add(m)
        queue.push(m)
      }
    }
  }
  return seen
}
