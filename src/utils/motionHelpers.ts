const MAX_STAGGER_BUCKET = 8;

/**
 * Maps an item index to a capped CSS stagger utility class (`erp-stagger-0` .. `erp-stagger-8`).
 * Capping prevents long lists from feeling sluggish while keeping short lists visibly fluid.
 */
export function getStaggerClass(index: number, maxBucket: number = MAX_STAGGER_BUCKET): string {
  const safeMax = Math.max(0, Math.min(MAX_STAGGER_BUCKET, Math.floor(maxBucket)));
  if (!Number.isFinite(index) || index <= 0) {
    return 'erp-stagger-0';
  }
  const bucket = Math.min(Math.floor(index), safeMax);
  return `erp-stagger-${bucket}`;
}

/**
 * Produces a deterministic transition key from a filter scope and the currently visible item IDs.
 * Animations replay smoothly whenever the filter or matched result set changes, without
 * unnecessarily re-flashing rows on keystrokes that leave the matched IDs unchanged.
 */
export function buildFilterTransitionKey(
  scope: string,
  itemIds: ReadonlyArray<string>
): string {
  const cleanScope = scope.trim().toLowerCase() || 'default';
  if (itemIds.length === 0) {
    return `${cleanScope}::empty`;
  }
  const sample = itemIds.slice(0, 24).join(',');
  return `${cleanScope}::${itemIds.length}::${sample}`;
}
