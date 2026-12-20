import { getApps, initializeApp } from 'firebase-admin/app';
import { getDatabase } from 'firebase-admin/database';
import * as functions from 'firebase-functions/v1';

if (getApps().length === 0) {
  initializeApp();
}

export default functions.auth.user().onCreate(() => {
  return getDatabase()
    .ref('/num_users')
    .transaction(legacyUserCount => {
      return (legacyUserCount || 0) + 1;
    });
});
