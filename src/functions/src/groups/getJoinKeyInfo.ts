import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { onCall } from 'firebase-functions/v2/https';
import getJoinKeyData from './utils/getJoinKeyData';

interface submitToProblemArgs {
  key: string;
}

if (getApps().length === 0) {
  initializeApp();
}

export default onCall<submitToProblemArgs>(async request => {
  const { key } = request.data ?? {};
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

  const groupData = await getFirestore()
    .collection('groups')
    .doc(keyData.groupId)
    .get()
    .then(snapshot => snapshot.data());

  return {
    success: true,
    name: groupData?.name,
  };
});
