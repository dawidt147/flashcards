export type FolderLike = {
  id?: string;
  slug: string;
  title: string;
  parentId?: string | null;
  parentSlug?: string | null;
};

export type FolderTreeNode<T extends FolderLike> = {
  folder: T;
  depth: number;
  pathLabel: string;
  children: FolderTreeNode<T>[];
};

export type FlatFolderItem<T extends FolderLike> = {
  folder: T;
  depth: number;
  pathLabel: string;
  hasChildren: boolean;
};

export function buildFolderTree<T extends FolderLike>(folders: T[]): FolderTreeNode<T>[] {
  const bySlug = new Map(folders.map((folder) => [folder.slug, folder]));
  const childrenByParent = new Map<string | null, T[]>();

  for (const folder of folders) {
    const parentSlug =
      folder.parentSlug && bySlug.has(folder.parentSlug) && folder.parentSlug !== folder.slug
        ? folder.parentSlug
        : null;
    const list = childrenByParent.get(parentSlug);
    if (list) list.push(folder);
    else childrenByParent.set(parentSlug, [folder]);
  }

  for (const list of childrenByParent.values()) {
    list.sort((a, b) => a.title.localeCompare(b.title));
  }

  const visited = new Set<string>();

  function build(parentSlug: string | null, depth: number, prefix: string): FolderTreeNode<T>[] {
    const list = childrenByParent.get(parentSlug) ?? [];
    const nodes: FolderTreeNode<T>[] = [];
    for (const folder of list) {
      if (visited.has(folder.slug)) continue;
      visited.add(folder.slug);
      const pathLabel = prefix ? `${prefix} / ${folder.title}` : folder.title;
      nodes.push({
        folder,
        depth,
        pathLabel,
        children: build(folder.slug, depth + 1, pathLabel),
      });
    }
    return nodes;
  }

  const roots = build(null, 0, "");

  // Fallback for any disconnected cycles if legacy data existed
  for (const folder of folders) {
    if (!visited.has(folder.slug)) {
      visited.add(folder.slug);
      roots.push({
        folder,
        depth: 0,
        pathLabel: folder.title,
        children: [],
      });
    }
  }

  return roots;
}

export function flattenFolderTree<T extends FolderLike>(folders: T[]): FlatFolderItem<T>[] {
  const tree = buildFolderTree(folders);
  const flat: FlatFolderItem<T>[] = [];

  function walk(nodes: FolderTreeNode<T>[]) {
    for (const node of nodes) {
      flat.push({
        folder: node.folder,
        depth: node.depth,
        pathLabel: node.pathLabel,
        hasChildren: node.children.length > 0,
      });
      walk(node.children);
    }
  }

  walk(tree);
  return flat;
}

export function descendantSlugs<T extends FolderLike>(folders: T[], rootSlug: string): Set<string> {
  const childrenByParent = new Map<string, string[]>();
  for (const folder of folders) {
    if (!folder.parentSlug) continue;
    const list = childrenByParent.get(folder.parentSlug);
    if (list) list.push(folder.slug);
    else childrenByParent.set(folder.parentSlug, [folder.slug]);
  }

  const result = new Set<string>([rootSlug]);
  const queue = [rootSlug];
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const child of childrenByParent.get(current) ?? []) {
      if (!result.has(child)) {
        result.add(child);
        queue.push(child);
      }
    }
  }
  return result;
}

export function folderBreadcrumb<T extends FolderLike>(folders: T[], slug: string): T[] {
  const bySlug = new Map(folders.map((folder) => [folder.slug, folder]));
  const trail: T[] = [];
  const seen = new Set<string>();
  let current = bySlug.get(slug);
  while (current && !seen.has(current.slug)) {
    seen.add(current.slug);
    trail.unshift(current);
    current = current.parentSlug ? bySlug.get(current.parentSlug) : undefined;
  }
  return trail;
}
