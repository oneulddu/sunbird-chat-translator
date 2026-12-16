export function clock() {
    let now = 0;
    const timers = [];
    function sleep(ms) {
        return new Promise(resolve => timers.push({ at: now + ms, resolve }));
    }
    function advance(ms) {
        now += ms;
        for (const timer of timers.splice(0)) {
            if (timer.at <= now) timer.resolve();
            else timers.push(timer);
        }
    }
    return { sleep, advance, now: () => now };
}
