import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { JoinGroupLink } from '../../../../models/groups/groups';

export type JoinKeyValidationError = {
  errorCode: 'KEY_NOT_FOUND' | 'INVALID_KEY';
  message: string;
};

export function assertValidJoinKey(key: unknown): void {
  if (
    typeof key !== 'string' ||
    key.trim() === '' ||
    key === '.' ||
    key === '..' ||
    key.includes('/')
  ) {
    throw new HttpsError(
      'invalid-argument',
      'A valid join key must be provided.'
    );
  }
}

export function validateJoinKeyData(
  keyData: JoinGroupLink | undefined,
  nowMs: number = Date.now()
): JoinKeyValidationError | null {
  if (!keyData) {
    return {
      errorCode: 'KEY_NOT_FOUND',
      message: 'The given key does not exist.',
    };
  }

  if (
    keyData.revoked ||
    (typeof keyData.maxUses === 'number' &&
      keyData.numUses >= keyData.maxUses) ||
    (keyData.expirationTime && keyData.expirationTime.toMillis() <= nowMs)
  ) {
    return {
      errorCode: 'INVALID_KEY',
      message: 'The given key is no longer valid.',
    };
  }

  return null;
}

export default async function getJoinKeyData(
  key: string
): Promise<JoinGroupLink> {
  assertValidJoinKey(key);

  const keyData = await getFirestore()
    .collection('group-join-links')
    .doc(key)
    .get()
    .then(snapshot => snapshot.data() as JoinGroupLink | undefined);

  const error = validateJoinKeyData(keyData);
  if (error || !keyData) {
    return Promise.reject(
      error ?? {
        errorCode: 'KEY_NOT_FOUND',
        message: 'The given key does not exist.',
      }
    );
  }

  return keyData;
}
