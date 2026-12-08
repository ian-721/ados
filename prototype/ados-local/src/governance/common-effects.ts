/** Shared effect logic lives in the already-pinned v2 reducer, preserving old wire pin sets. */
export { observationOf, cancelEffect, orphanEffect, restrictEffects, assertNewEffect, observeEffect } from './v2-reducer.js';
