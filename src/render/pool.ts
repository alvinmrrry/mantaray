/**
 * Tiny generic object pool. Pure TypeScript (no Phaser), unit-testable in Node.
 * OWNER: W4 (render-audio).
 */
export class ObjectPool<T> {
  private free: T[] = []
  private createdCount = 0

  /** Reuses a released object if available, otherwise creates one. */
  acquire(create: () => T): T {
    const reused = this.free.pop()
    if (reused !== undefined) return reused
    this.createdCount++
    return create()
  }

  /** Returns an object to the pool for reuse. */
  release(item: T): void {
    this.free.push(item)
  }

  /** Total number of objects ever created by this pool. */
  get created(): number {
    return this.createdCount
  }

  /** Number of objects currently sitting in the free list. */
  get available(): number {
    return this.free.length
  }

  /** Drops all free references (does not destroy the objects themselves). */
  clear(): void {
    this.free.length = 0
  }
}
