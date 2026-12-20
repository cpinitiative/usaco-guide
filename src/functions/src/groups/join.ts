import { getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import getJoinKeyData from './utils/getJoinKeyData';

interface submitToProblemArgs {
  key: string;
}

if (getApps().length === 0) {
  initializeApp();
}

export default onCall<submitToProblemArgs>(async request => {
  const { key } = request.data ?? {};
  const callerUid = request.auth?.uid;

  if (!callerUid) {
    throw new HttpsError('unauthenticated', 'Caller must be logged in.');
  }

  let keyData;
  try {
    keyData = await getJoinKeyData(key);
  } catch (e: any) {
    return {
      success: false,
      errorCode: e.errorCode,
      message: e.message,
    };
  }

  const db = getFirestore();
  const groupData = await db
    .collection('groups')
    .doc(keyData.groupId)
    .get()
    .then(snapshot => snapshot.data());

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

  if (keyData.allowedEmails !== null) {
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

  await Promise.all([
    db
      .collection('groups')
      .doc(keyData.groupId)
      .update({
        memberIds: FieldValue.arrayUnion(callerUid),
      }),
    db
      .collection('group-join-links')
      .doc(key)
      .update({
        usedBy: FieldValue.arrayUnion(callerUid),
        numUses: FieldValue.increment(1),
      }),
  ]);

  return { success: true, groupId: keyData.groupId };
});
