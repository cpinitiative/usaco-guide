import { getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { GroupData } from '../../../models/groups/groups';
import getMembershipKey from './utils/getMembershipKey';
import getPermissionLevel from './utils/getPermissionLevel';

interface UpdateMemberPermissionsArgs {
  groupId: string;
  targetUid: string;
  newPermissionLevel: 'OWNER' | 'ADMIN' | 'MEMBER';
}

if (getApps().length === 0) {
  initializeApp();
}

export default onCall<UpdateMemberPermissionsArgs>(async request => {
  const { groupId, targetUid, newPermissionLevel } = request.data ?? {};
  const callerUid = request.auth?.uid;

  if (!callerUid) {
    throw new HttpsError('unauthenticated', 'Caller must be logged in.');
  }

  if (targetUid === callerUid) {
    return {
      success: false,
      errorCode: 'UPDATING_SELF',
    };
  } else if (!['OWNER', 'ADMIN', 'MEMBER'].includes(newPermissionLevel)) {
    return {
      success: false,
      errorCode: 'INVALID_NEW_PERMISSION_LEVEL',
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
  } else if (permissionLevel !== 'OWNER') {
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
  } else if (targetPermissionLevel === newPermissionLevel) {
    return {
      success: false,
      errorCode: 'ALREADY_NEW_PERMISSION_LEVEL',
    };
  }

  await groupRef.update({
    [getMembershipKey(targetPermissionLevel)]:
      FieldValue.arrayRemove(targetUid),
    [getMembershipKey(newPermissionLevel)]:
      FieldValue.arrayUnion(targetUid),
  });

  return { success: true };
});