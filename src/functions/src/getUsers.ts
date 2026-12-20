import { getApps, initializeApp } from 'firebase-admin/app';
import {
  getAuth,
  GetUsersResult,
  UserIdentifier,
  UserRecord,
} from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

if (getApps().length === 0) {
  initializeApp();
}

interface GetUsersRequest {
  users: ({ uid: string } | { email: string })[];
}

export default onCall<GetUsersRequest>(async request => {
  const { users } = request.data ?? {};
  const callerUid = request.auth?.uid;

  if (!callerUid || !users || users.length === 0) {
    throw new HttpsError(
      'invalid-argument',
      'The function was not called with the correct data, or the caller is not logged in.'
    );
  }

  const auth = getAuth();
  const caller = await auth.getUser(callerUid);

  const classesPermissions = await getFirestore()
    .collection('classes')
    .doc('permissions')
    .get()
    .then(snapshot => snapshot.data());

  if (
    !caller.customClaims?.isAdmin &&
    !classesPermissions?.admins?.includes(callerUid) &&
    !classesPermissions?.instructors?.includes(callerUid)
  ) {
    throw new HttpsError(
      'permission-denied',
      'Caller is not an admin or instructor.'
    );
  }

  const remainingUsers = [...users];
  const getUserPromises: Promise<GetUsersResult>[] = [];
  while (remainingUsers.length > 0) {
    getUserPromises.push(auth.getUsers(remainingUsers.splice(0, 100)));
  }

  const results = await Promise.all(getUserPromises);
  return results.reduce(
    (acc, el) => ({
      notFound: [...acc.notFound, ...el.notFound],
      users: [...acc.users, ...el.users],
    }),
    {
      notFound: [] as UserIdentifier[],
      users: [] as UserRecord[],
    }
  );
});
