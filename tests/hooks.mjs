// Lets the real app code run in Node: SQLite is real, the phone's sensors are faked.
import { registerHooks } from 'node:module';
const here = new URL('.', import.meta.url);
registerHooks({
  resolve(spec, ctx, next) {
    if (spec === 'expo-sqlite') return { url: new URL('fake-sqlite.ts', here).href, shortCircuit: true };
    if (spec === './device') return { url: new URL('fake-device.ts', here).href, shortCircuit: true };
    if (spec.startsWith('.') && !/\.\w+$/.test(spec)) return next(spec + '.ts', ctx);
    return next(spec, ctx);
  },
});
