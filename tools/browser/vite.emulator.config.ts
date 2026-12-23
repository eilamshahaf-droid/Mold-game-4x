// The playtest build, except that it can only talk to a Firestore emulator on this machine.
// Used by test_upload.py. Without ?emu=PORT it refuses to start, so it can never reach the real database.
import base from '../../vite.playtest.config';

const HOOK = 'export const db = createFirestoreInstance();';

export default {
  ...base,
  plugins: [
    ...(base.plugins ?? []),
    {
      name: 'firestore-emulator',
      enforce: 'pre' as const,
      transform(code: string, id: string) {
        if (!id.endsWith('/src/firebase.ts')) return null;
        if (!code.includes(HOOK)) throw new Error('firebase.ts changed: update HOOK in vite.emulator.config.ts');
        return (
          `import { connectFirestoreEmulator } from 'firebase/firestore';\n` +
          code.replace(
            HOOK,
            `const emu = Number(new URLSearchParams(location.search).get('emu'));
if (!emu) throw new Error('emulator build: no ?emu=PORT');
${HOOK}
connectFirestoreEmulator(db, '127.0.0.1', emu);`
          )
        );
      },
    },
  ],
};
