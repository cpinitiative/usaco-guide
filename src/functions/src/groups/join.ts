import { getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { GroupData, JoinGroupLink } from '../../../models/groups/groups';
import {
  assertValidJoinKey,
  validateJoinKeyData,
} from './utils/getJoinKeyData';

interface JoinGroupArgs {
  key: string;
}

if (getApps().length === 0) {
  initializeApp();
}

export default onCall<JoinGroupArgs>(async request => {
  const { key } = request.data ?? {};
  const callerUid = request.auth?.uid;

  if (!callerUid) {
    throw new HttpsError('unauthenticated', 'Caller must be logged in.');
  }

  assertValidJoinKey(key);

  const db = getFirestore();
  const joinLinkRef = db.collection('group-join-links').doc(key);

  return db.runTransaction(async transaction => {
    const keySnapshot = await transaction.get(joinLinkRef);
    const keyData = keySnapshot.data() as JoinGroupLink | undefined;
    const keyError = validateJoinKeyData(keyData);

    if (keyError || !keyData) {
      return {
        success: false,
        errorCode: keyError?.errorCode ?? 'KEY_NOT_FOUND',
        message: keyError?.message ?? 'The given key does not exist.',
      };
    }

    const groupRef = db.collection('groups').doc(keyData.groupId);
    const groupSnapshot = await transaction.get(groupRef);
    const groupData = groupSnapshot.data() as GroupData | undefined;

    if (!groupData) {
      return {
        success: false,
        errorCode: 'GROUP_NOT_FOUND',
        message:
          'We were unable to find the requested group. It may have been deleted.',
      };
    } else if (
      groupData.memberIds.includes(callerUid) ||
      groupData.adminIds.includes(callerUid) ||
      groupData.ownerIds.includes(callerUid)
    ) {
      return {
        success: false,
        errorCode: 'ALREADY_IN_GROUP',
        message: "You're already in this group, so you can't join it again.",
        groupId: keyData.groupId,
      };
    }

    if (Array.isArray(keyData.allowedEmails)) {
      const callerEmail = request.auth?.token.email?.toLowerCase();
      const allowedEmails = keyData.allowedEmails.map(email =>
        email.trim().toLowerCase()
      );

      if (!callerEmail || !allowedEmails.includes(callerEmail)) {
        return {
          success: false,
          errorCode: 'EMAIL_NOT_ALLOWED',
          message: 'Your email address is not allowed to use this join link.',
        };
      }
    }

    transaction.update(groupRef, {
      memberIds: FieldValue.arrayUnion(callerUid),
    });
    transaction.update(joinLinkRef, {
      usedBy: FieldValue.arrayUnion(callerUid),
      numUses: FieldValue.increment(1),
    });

    return { success: true, groupId: keyData.groupId };
  });
});
