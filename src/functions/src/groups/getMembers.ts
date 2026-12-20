import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, GetUsersResult } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { GroupData } from '../../../models/groups/groups';

if (getApps().length === 0) {
  initializeApp();
}

interface GetMembersRequest {
  groupId: string;
}

export default onCall<GetMembersRequest>(async request => {
  const { groupId } = request.data ?? {};
  const callerUid = request.auth?.uid;

  if (!callerUid || !groupId) {
    throw new HttpsError(
      'invalid-argument',
      'The function was not called with the correct data, or the caller is not logged in.'
    );
  }

  const groupData = await getFirestore()
    .collection('groups')
    .doc(groupId)
    .get()
    .then(snapshot => snapshot.data() as GroupData | undefined);

  if (!groupData) {
    throw new HttpsError('not-found', 'The requested group does not exist.');
  }

  const isAdmin =
    groupData.ownerIds.includes(callerUid) ||
    groupData.adminIds.includes(callerUid);

  if (!isAdmin && !groupData.memberIds.includes(callerUid)) {
    throw new HttpsError(
      'permission-denied',
      'The calling user is not a member of the requested group.'
    );
  }

  const members = [
    ...groupData.ownerIds,
    ...groupData.adminIds,
    ...groupData.memberIds,
  ];
  const auth = getAuth();
  const getUserPromises: Promise<GetUsersResult>[] = [];

  // getUsers limits to 100, which a group could theoretically exceed
  // while users remain, get the data for the first 100
  while (members.length > 0) {
    getUserPromises.push(
      auth.getUsers(members.splice(0, 100).map(uid => ({ uid })))
    );
  }

  return (await Promise.all(getUserPromises))
    .flatMap(result => {
      if (result.notFound.length !== 0) {
        throw new HttpsError(
          'internal',
          'A user ID in the firebase document could not be fetched.'
        );
      }
      return result.users;
    })
    .map(u => ({
      ...(isAdmin ? { email: u.email } : {}),
      uid: u.uid,
      displayName: u.displayName,
      photoURL: u.photoURL,
    }));
});
