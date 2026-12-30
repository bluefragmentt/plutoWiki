import type { PageTreeNode } from "./types";

/** A stable key for a sidebar row, used to store a custom order. */
export function treeNodeKey(node: PageTreeNode): string {
  return node.type === "branch" ? `branch:${node.path}` : `page:${node.slug}`;
}
