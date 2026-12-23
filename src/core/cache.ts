import { azureEndpoint, redact, type Provider, type Translation } from "./providers.ts";
import { normalize, googleCode, keyless, services } from "./languages.ts";
import type { Scheduler } from "./queue.ts";

// cyrb64 by bryc (public domain).
export function cyrb64(input: string) {
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < input.length; i++) {
        a = Math.imul(a ^ input.charCodeAt(i), 2654435761);
        b = Math.imul(b ^ input.charCodeAt(i), 1597334677);
    }
    a = Math.imul(a ^ a >>> 16, 2246822507) ^ Math.imul(b ^ b >>> 13, 3266489909);
    b = Math.imul(b ^ b >>> 16, 2246822507) ^ Math.imul(a ^ a >>> 13, 3266489909);
    return (a >>> 0).toString(16).padStart(8, "0") + (b >>> 0).toString(16).padStart(8, "0");
}

export function identity(provider: Provider, account: string, channel: string, from: string, to: string, text: string) {
    const service = provider.service;
    const credentials = keyless(service) ? [] : service === "azure" ?
        [cyrb64(provider.azureKey.trim()), azureEndpoint(provider.endpoint), provider.region.trim()] :
        [cyrb64(provider.deepKey.trim()), provider.fallback];
    const target = normalize(to, service);
    const tuple = JSON.stringify([account, service, credentials, normalize(from, service, true), target, channel, cyrb64(text)]);
    return { key: cyrb64(tuple), channel, language: googleCode(target) };
}
type Identity = ReturnType<typeof identity>;
type Entry = Identity & { created: number; result: Translation };
function validEntry(entry: Entry) {
    const result = entry?.result;
    return typeof entry?.key === "string" && /^[0-9a-f]{16}$/.test(entry.key) &&
        typeof entry.channel === "string" && typeof entry.language === "string" && !!entry.language &&
        Number.isFinite(entry.created) && entry.created >= 0 &&
        typeof result?.text === "string" && !!result.text.trim() && typeof result.detected === "string" &&
        typeof result.service === "string" && Object.hasOwn(services, result.service) &&
        (result.confidence === undefined || Number.isFinite(result.confidence));
}
interface Store {
    get<T>(key: string): T | undefined;
    set(key: string, value: unknown): void;
    delete(key: string): void;
    keys(): string[];
}
export type Clear = "channel" | "language" | "expired" | "account" | "all";
const namespace = "ct:cache:";
const dayMs = 86400000;
const hitPersistMs = 60000;
const writeDelayMs = 3000;
const maxWriteDelayMs = 15000;

export class Cache {
    private store: Store;
    private scheduler: Scheduler;
    private now: () => number;
    private key = "";
    private max = 1500;
    private ttl = 30 * dayMs;
    private entries = new Map<string, Entry>();
    private hits = 0;
    private misses = 0;
    private pending?: () => void;
    private dirty = false;
    private lastWrite = 0;
    private saveSoon;
    private onStorageError?: () => void;

    constructor(store: Store, scheduler: Scheduler, now = Date.now, onStorageError?: () => void) {
        this.store = store;
        this.scheduler = scheduler;
        this.now = now;
        this.onStorageError = onStorageError;
        this.saveSoon = scheduler.debounce(writeDelayMs, maxWriteDelayMs, () => this.flush());
    }

    configure(account: string, max = 1500, days = 30) {
        const key = account ? namespace + account : "";
        this.max = Math.min(5000, Math.max(0, Math.floor(max)));
        this.ttl = Math.max(0, days) * dayMs;
        let cleanup = false;
        if (this.key !== key) {
            this.flush();
            this.dirty = false;
            this.lastWrite = 0;
            this.key = key;
            this.hits = this.misses = 0;
            this.entries.clear();
            if (key) {
                let stored;
                try { stored = this.store.get<unknown>(key); }
                catch (error) {
                    this.key = "";
                    if (!this.onStorageError) throw error;
                    this.onStorageError();
                    return;
                }
                if (Array.isArray(stored)) {
                    for (const entry of stored) {
                        if (!validEntry(entry) || this.expired(entry)) {
                            cleanup = true;
                            continue;
                        }
                        if (this.entries.delete(entry.key)) cleanup = true;
                        this.entries.set(entry.key, entry);
                    }
                } else if (stored !== undefined) {
                    this.onStorageError?.();
                    cleanup = true;
                }
            }
        } else {
            for (const entry of this.entries.values()) if (this.expired(entry)) {
                this.entries.delete(entry.key);
                cleanup = true;
            }
        }
        while (this.entries.size > this.max) {
            this.entries.delete(this.entries.keys().next().value!);
            cleanup = true;
        }
        if (cleanup) this.changed();
    }

    private expired(entry: Entry) { return this.now() - entry.created >= this.ttl; }

    get(id: Identity) {
        const entry = this.entries.get(id.key);
        if (!entry || this.expired(entry)) {
            if (this.entries.delete(id.key)) this.changed();
            this.misses++;
            return;
        }
        this.hits++;
        this.entries.delete(id.key);
        this.entries.set(id.key, entry);
        this.dirty = true;
        if (!this.pending) {
            this.pending = this.scheduler.after(Math.max(writeDelayMs, this.lastWrite + hitPersistMs - this.now()), () => this.flush());
        }
        return entry.result;
    }

    put(id: Identity, result: Translation, provider: Provider) {
        if (!this.key || !this.max || !this.ttl || result.service !== provider.service) return;
        if (result.text !== redact(result.text, provider) || result.detected !== redact(result.detected, provider)) return;
        this.entries.delete(id.key);
        this.entries.set(id.key, { ...id, created: this.now(), result });
        if (this.entries.size > this.max) this.entries.delete(this.entries.keys().next().value!);
        this.changed();
    }

    stats() {
        const expired = [...this.entries.values()].filter(entry => this.expired(entry)).length;
        return { entries: this.entries.size, expired, hits: this.hits, misses: this.misses };
    }

    clear(scope: Clear, value?: string) {
        if (scope === "all") {
            for (const key of this.store.keys()) if (key.startsWith(namespace) && key !== this.key) this.store.delete(key);
        }
        const remaining = new Map(this.entries);
        for (const entry of remaining.values()) {
            if (scope === "account" || scope === "all" || (scope === "expired" ? this.expired(entry) : entry[scope] === value))
                remaining.delete(entry.key);
        }
        this.persist(remaining);
        this.entries = remaining;
        if (scope === "account" || scope === "all") this.hits = this.misses = 0;
    }

    private changed() {
        this.dirty = true;
        this.saveSoon.schedule();
    }

    private cancelScheduled() {
        this.saveSoon.cancel();
        this.pending?.();
        this.pending = undefined;
    }

    private persist(entries: Map<string, Entry>) {
        if (!this.key) return;
        if (entries.size) this.store.set(this.key, [...entries.values()]);
        else this.store.delete(this.key);
        this.cancelScheduled();
        this.dirty = false;
        this.lastWrite = this.now();
    }

    flush() {
        if (!this.dirty) return;
        try {
            this.persist(this.entries);
        } catch (error) {
            this.cancelScheduled();
            if (!this.onStorageError) throw error;
            this.onStorageError();
        }
    }
}
