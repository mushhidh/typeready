export function mistakeRecovery(misses: number, correctSinceLastMiss: number) {
  const required = Math.min(misses, 2);
  return {
    misses,
    correctSinceLastMiss,
    required,
    recurring: misses >= 2,
    unresolved: correctSinceLastMiss < required,
  };
}
