/**
 * The "For Later" status used to be called "Skipped". Existing users still have
 * "Skipped" saved in Firestore and localStorage, so convert it when loading.
 */
export const renameLegacyStatus = <T extends string>(status: T): T =>
  (status as string) === 'Skipped' ? ('For Later' as T) : status;

export const renameLegacyStatuses = <T extends string>(
  progress: Record<string, T>
): Record<string, T> =>
  Object.fromEntries(
    Object.entries(progress ?? {}).map(([id, status]) => [
      id,
      renameLegacyStatus(status),
    ])
  );
