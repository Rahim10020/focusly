/**
 * Changes still on their way to the database. What is read meanwhile does not
 * have them yet, and would undo them on screen.
 */
export class PendingWrites {
  private readonly writes = new Set<Promise<unknown>>();
  private count = 0;

  track<T>(write: Promise<T>): Promise<T> {
    this.count++;
    this.writes.add(write);
    const forget = () => this.writes.delete(write);
    write.then(forget, forget);
    return write;
  }

  /** Reads once every change is saved, and again if others came meanwhile */
  async read<T>(fetchData: () => Promise<T>): Promise<T> {
    for (;;) {
      while (this.writes.size > 0) await Promise.allSettled(this.writes);
      const { count } = this;
      const data = await fetchData();
      if (count === this.count) return data;
    }
  }
}
