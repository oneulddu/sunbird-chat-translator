import type { Scheduler } from "../core/queue.ts";

type Entry = {
    original: string;
    editedTimestamp: string | null;
    translated: string;
    variants: string[];
    detected: string;
    target: string;
};
const key = "ct:replaced";
const maxEntries = 200;
const maxVariants = 4;
const idleMs = 250;
const maxWaitMs = 1000;

function recent(bodies: string[]) {
    return [...new Set(bodies)].slice(0, maxVariants);
}

export class Recovery {
    private loaded = false;
    private entries = new Map<string, Entry>();
    private dirty = false;
    private save;
    private warn;

    constructor(scheduler: Scheduler, warn: () => void) {
        this.warn = warn;
        this.save = scheduler.debounce(idleMs, maxWaitMs, () => this.flush());
    }

    load() {
        if (this.loaded) return;
        try {
            const saved = phoenix.storage.get<Record<string, Entry & { displayed?: string }>>(key);
            for (const [id, entry] of Object.entries(saved ?? {}).slice(-maxEntries)) {
                if (typeof entry?.original !== "string" || typeof entry.translated !== "string" ||
                    !(entry.editedTimestamp === null || typeof entry.editedTimestamp === "string")) continue;
                const { original, translated, editedTimestamp, detected, target } = entry;
                const variants = Array.isArray(entry.variants) ? entry.variants.filter(body => typeof body === "string")
                    : [entry.displayed ?? translated];
                this.entries.set(id, { original, translated, editedTimestamp, detected, target, variants: recent(variants) });
            }
            this.loaded = true;
        } catch {
            this.warn();
        }
    }

    get ready() { return this.loaded; }
    has(id: string) { return this.entries.has(id); }

    observe(message: Phoenix.Message, authoritative: boolean, canConfirmOriginal: boolean) {
        const { id, content } = message;
        const edited = message.edited_timestamp ?? null;
        const entry = this.entries.get(id);
        if (!entry) return;
        const matches = content === entry.translated || entry.variants.includes(content);
        if (edited !== entry.editedTimestamp) {
            if (entry.editedTimestamp && (edited === null || Date.parse(edited) < Date.parse(entry.editedTimestamp))) return;
            this.forget(id);
            return;
        }
        if (content === entry.original) {
            if (canConfirmOriginal) this.forget(id);
            return;
        }
        if (matches) {
            this.entries.delete(id);
            this.entries.set(id, entry);
            return entry;
        }
        if (authoritative) this.forget(id);
    }

    put(id: string, { displayed, ...entry }: Omit<Entry, "variants"> & { displayed: string }) {
        const previous = this.entries.get(id);
        const variants = previous?.editedTimestamp === entry.editedTimestamp ? previous.variants : [];
        this.entries.delete(id);
        this.entries.set(id, { ...entry, variants: recent([displayed, ...variants]) });
        if (this.entries.size > maxEntries) this.entries.delete(this.entries.keys().next().value!);
        this.dirty = true;
        if (this.entries.size === 1) this.flush();
        else this.save.schedule();
    }

    forget(id: string) {
        if (!this.entries.delete(id)) return;
        this.dirty = true;
        this.save.schedule();
    }

    flush() {
        this.save.cancel();
        if (!this.dirty) return;
        try {
            if (this.entries.size) phoenix.storage.set(key, Object.fromEntries(this.entries));
            else phoenix.storage.delete(key);
            this.dirty = false;
        } catch {
            this.warn();
        }
    }

    clear() {
        for (const stored of phoenix.storage.keys()) {
            if (stored === key || stored.startsWith(`${key}:`)) phoenix.storage.delete(stored);
        }
        this.save.cancel();
        this.entries.clear();
        this.dirty = false;
        this.loaded = true;
    }
}
