export type BudgetStatus = 'ok' | 'failed' | 'timed-out' | 'cancelled';
export type StepReceipt = { label: string; status: BudgetStatus; elapsedMs: number };
export type Receipt = { budgetMs: number; elapsedMs: number; stages: StepReceipt[] };
export type StepContext = { signal: AbortSignal; remainingMs: () => number };
export interface BudgetContext extends StepContext {
  step<T>(label: string, work: (context: StepContext) => T | PromiseLike<T>, options?: { maxMs?: number }): Promise<T>;
}
export type BudgetResult<T> =
  | { status: 'ok'; value: T; receipt: Receipt }
  | { status: Exclude<BudgetStatus, 'ok'>; error: unknown; receipt: Receipt };
export declare class DeadlineExceeded extends Error {}
export declare function runWithBudget<T>(ms: number, work: (context: BudgetContext) => T | PromiseLike<T>, options?: { signal?: AbortSignal }): Promise<BudgetResult<T>>;
