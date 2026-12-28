import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { onCall } from 'firebase-functions/v2/https';
import { GroupData, JoinGroupLink } from '../../../models/groups/groups';
import {
  assertValidJoinKey,
  validateJoinKeyData,
} from './utils/getJoinKeyData';

interface GetJoinKeyInfoArgs {
  key: string;
}

if (getApps().length === 0) {
  initializeApp();
}

export default onCall<GetJoinKeyInfoArgs>(async request => {
  const { key } = request.data ?? {};
  assertValidJoinKey(key);

  const db = getFirestore();
  const keyData = await db
    .collection('group-join-links')
    .doc(key)
    .get()
    .then(snapshot => snapshot.data() as JoinGroupLink | undefined);

  const keyError = validateJoinKeyData(keyData);
  if (keyError || !keyData) {
    return {
      success: false,
      errorCode: keyError?.errorCode ?? 'KEY_NOT_FOUND',
      message: keyError?.message ?? 'The given key does not exist.',
    };
  }

  const groupData = await db
    .collection('groups')
    .doc(keyData.groupId)
    .get()
    .then(snapshot => snapshot.data() as GroupData | undefined);

  if (!groupData) {
    return {
      success: false,
      errorCode: 'GROUP_NOT_FOUND',
      message:
        'We were unable to find the requested group. It may have been deleted.',
    };
  }

  return {
    success: true,
    name: groupData.name,
  };
});
