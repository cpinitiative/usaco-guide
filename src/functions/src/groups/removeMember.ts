import { getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { GroupData } from '../../../models/groups/groups';
import getMembershipKey from './utils/getMembershipKey';
import getPermissionLevel from './utils/getPermissionLevel';

interface RemoveFromGroupArgs {
  groupId: string;
  targetUid: string;
}

if (getApps().length === 0) {
  initializeApp();
}

export default onCall<RemoveFromGroupArgs>(async request => {
  const { groupId, targetUid } = request.data ?? {};
  const callerUid = request.auth?.uid;

  if (!callerUid) {
    throw new HttpsError('unauthenticated', 'Caller must be logged in.');
  }

  if (targetUid === callerUid) {
    return {
      success: false,
      errorCode: 'REMOVING_SELF',
    };
  }

  const db = getFirestore();
  const groupRef = db.collection('groups').doc(groupId);
  const groupDataSnapshot = await groupRef.get();

  if (!groupDataSnapshot.exists) {
    return {
      success: false,
      errorCode: 'GROUP_NOT_FOUND',
    };
  }

  const groupData = groupDataSnapshot.data() as GroupData;
  const permissionLevel = getPermissionLevel(callerUid, groupData);

  if (permissionLevel === 'NOT_MEMBER') {
    return {
      success: false,
      errorCode: 'GROUP_NOT_FOUND',
    };
  }

  if (permissionLevel !== 'OWNER') {
    return {
      success: false,
      errorCode: 'PERMISSION_DENIED',
    };
  }

  const targetPermissionLevel = getPermissionLevel(targetUid, groupData);
  if (targetPermissionLevel === 'NOT_MEMBER') {
    return {
      success: false,
      errorCode: 'MEMBER_NOT_FOUND',
    };
  }

  const batch = db.batch();
  batch.update(groupRef, {
    [getMembershipKey(targetPermissionLevel)]:
      FieldValue.arrayRemove(targetUid),
  });
  batch.delete(groupRef.collection('leaderboard').doc(targetUid));

  await batch.commit();

  return { success: true };
});
