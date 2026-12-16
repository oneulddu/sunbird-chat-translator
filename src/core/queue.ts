export type Sleep = (ms: number) => Promise<void>;
type Cancel = () => void;

export class Scheduler {
    private tasks = new Set<Cancel>();
    private sleep: Sleep;
    private disposed = false;

    constructor(sleep: Sleep) { this.sleep = sleep; }

    after(ms: number, callback: () => void): Cancel {
        if (this.disposed) throw new Error("cancelled");
        const cancel = () => { this.tasks.delete(cancel); };
        this.tasks.add(cancel);
        void this.sleep(ms).then(() => {
            if (this.tasks.delete(cancel)) callback();
        });
        return cancel;
    }

    debounce(ms: number, maxWaitMs: number, callback: () => void) {
        let idle: Cancel | undefined, ceiling: Cancel | undefined;
        function cancel() {
            idle?.();
            ceiling?.();
            idle = ceiling = undefined;
        }
        function fire() {
            cancel();
            callback();
        }
        return {
            schedule: () => {
                idle?.();
                idle = this.after(ms, fire);
                ceiling ??= this.after(maxWaitMs, fire);
            },
            cancel
        };
    }

    race<T>(work: Promise<T>, ms: number): Promise<T> {
        return new Promise<T>((resolve, reject) => {
            const abort = () => reject(new Error("cancelled"));
            const cancel = this.after(ms, () => {
                this.tasks.delete(abort);
                reject(new Error("timeout"));
            });
            this.tasks.add(abort);
            work.then(resolve, reject).finally(() => {
                this.tasks.delete(abort);
                cancel();
            });
        });
    }

    dispose() {
        this.disposed = true;
        for (const cancel of this.tasks) cancel();
        this.tasks.clear();
    }
}

type Priority = "interactive" | "background";
export interface Ticket<T> { promise: Promise<T>; cancel(): void }
interface Job<T> {
    key: string | symbol;
    work: (active: () => boolean) => Promise<T>;
    subscribers: Set<{ resolve(value: T): void; reject(error: Error): void }>;
    stopTimer: Cancel;
}
export class Queue<T, Unique = never> {
    private scheduler: Scheduler;
    private jobs = new Map<string | symbol, Job<T | Unique>>();
    private waiting = { interactive: new Set<Job<T | Unique>>(), background: new Set<Job<T | Unique>>() };
    private running = 0;
    private disposed = false;
    private options;

    constructor(scheduler: Scheduler, options = {
        concurrency: 4, interactive: 32, background: 96, queueMs: 10000, requestMs: 15000
    }) {
        this.scheduler = scheduler;
        this.options = options;
    }

    setConcurrency(limit: number) {
        if (!Number.isInteger(limit) || limit < 1) throw new Error("concurrency");
        this.options.concurrency = limit;
        this.pump();
    }

    request(key: string, priority: Priority, work: Job<T>["work"]): Ticket<T>;
    request(key: null, priority: Priority, work: Job<Unique>["work"]): Ticket<Unique>;
    request(sharedKey: string | null, priority: Priority, work: Job<T | Unique>["work"]): Ticket<T | Unique> {
        const key = sharedKey ?? Symbol();
        let cancel = () => {};
        const promise = new Promise<T | Unique>((resolve, reject) => {
            if (this.disposed) throw new Error("cancelled");
            const lane = this.waiting[priority];
            const existing = this.jobs.get(key);
            const promote = existing && priority === "interactive" && this.waiting.background.has(existing);
            if ((!existing || promote) && lane.size >= this.options[priority]) throw new Error("busy");
            const job: Job<T | Unique> = existing ?? {
                key, work, subscribers: new Set(),
                stopTimer: this.scheduler.after(this.options.queueMs, () => this.fail(job, "queueTimeout"))
            };
            if (!existing || promote) {
                if (promote) this.waiting.background.delete(job);
                lane.add(job);
                this.jobs.set(key, job);
            }
            const subscriber = { resolve, reject };
            job.subscribers.add(subscriber);
            cancel = () => {
                if (!job.subscribers.delete(subscriber)) return;
                reject(new Error("cancelled"));
                if (!job.subscribers.size) this.remove(job);
            };
            this.pump();
        });
        return { promise, cancel: () => cancel() };
    }

    private remove(job: Job<T | Unique>) {
        job.stopTimer();
        this.jobs.delete(job.key);
        this.waiting.interactive.delete(job);
        this.waiting.background.delete(job);
        job.subscribers.clear();
    }

    private fail(job: Job<T | Unique>, reason: string) {
        for (const sub of job.subscribers) sub.reject(new Error(reason));
        this.remove(job);
    }

    private pump() {
        while (this.running < this.options.concurrency) {
            const lane = this.waiting.interactive.size ? this.waiting.interactive : this.waiting.background;
            const job = lane.values().next().value;
            if (!job) break;
            lane.delete(job);
            this.running++;
            job.stopTimer();
            job.stopTimer = this.scheduler.after(this.options.requestMs, () => this.fail(job, "timeout"));
            void this.run(job);
        }
    }

    private async run(job: Job<T | Unique>) {
        const active = () => this.jobs.get(job.key) === job;
        try {
            const value = await job.work(active);
            for (const sub of job.subscribers) sub.resolve(value);
        } catch (error) {
            for (const sub of job.subscribers) sub.reject(error instanceof Error ? error : new Error("network"));
        } finally {
            if (active()) this.remove(job);
            // A timed-out fetch still occupies a physical slot until it settles.
            this.running--;
            this.pump();
        }
    }

    invalidate() {
        for (const job of this.jobs.values()) this.fail(job, "cancelled");
    }

    dispose() {
        this.disposed = true;
        this.invalidate();
    }
}
