import { describe, it } from 'vitest';
// performance/long-session: NOT TESTED. Needs a soak run (30+ min continuous
// play, heap/geometry trend) which headless swiftshader at fps ~0-5 cannot
// represent; a short harness run must not be dressed up as a soak test.
// Run on real phone / GPU browser before claiming leak-free long sessions.
describe('performance long-session', () => { it.todo('soak test on real GPU/phone — NOT TESTED'); });
