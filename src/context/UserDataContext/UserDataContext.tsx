import { getAuth, onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import debounce from 'lodash/debounce';
import * as React from 'react';
import { createContext, ReactNode, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { useFirebaseApp } from '../../hooks/useFirebase';
import { GroupData } from '../../models/groups/groups';
import { ModuleProgress } from '../../models/module';
import { ProblemProgress } from '../../models/problem';
import { ResourceProgress } from '../../models/resource';
import {
  renameLegacyStatus,
  renameLegacyStatuses,
} from '../../utils/legacyProgress';
import runMigration from './migration';
import { Language, Theme } from './properties/simpleProperties';
import { getLangFromUrl, updateLangURL } from './userLangQueryVariableUtils';
import { UserPermissionsContextProvider } from './UserPermissionsContext';

// What's actually stored in local storage / firebase
export type UserData = {
  consecutiveVisits: number;
  /** show tags on problems table */
  showTags: boolean;
  /** hide difficulty on problems table */
  hideDifficulty: boolean;
  /** hide modules in problems list (problems search page) */
  hideModules: boolean;
  /** show ignored modules in dashboard */
  showIgnored: boolean;
  /** wrap long lines in code blocks (otherwise they scroll horizontally) */
  wrapCode: boolean;
  /** used for usaco monthlies table (I think) */
  divisionTableQuery: {
    division: string;
    season: string;
  };
  /**
   * Which page of a paginated problems table the user last had open,
   * mapping `<module path>|<problem list id>` to a zero-indexed page number.
   */
  problemListPages: Record<string, number>;
  lang: Language;
  lastViewedModule: string;
  lastVisitDate: number; // timestamp
  numPageviews: number;
  // mapping timestamp to pageviews
  pageviewsPerDay: Record<number, number>;
  theme: Theme;
  // mapping module ID to progress
  userProgressOnModules: Record<string, ModuleProgress>;
  userProgressOnModulesActivity: {
    timestamp: number;
    moduleID: string;
    moduleProgress: ModuleProgress;
  }[];
  userProgressOnProblems: Record<string, ProblemProgress>;
  userProgressOnProblemsActivity: {
    timestamp: number;
    problemID: string;
    problemProgress: ProblemProgress;
  }[];
  userProgressOnResources: Record<string, ResourceProgress>;
};

// What's exposed in the context
type UserDataContextAPI = {
  userData: UserData | null;
  firebaseUser: User | null;
  forceFirebaseUserRerender: () => void;
  isLoaded: boolean;
  /**
   * See properties/hooks.ts for documentation on how this function works.
   */
  updateUserData: (
    updateFunc: (prevUserData: UserData) => {
      localStorageUpdate: Partial<UserData>;
      firebaseUpdate: object;
    }
  ) => void;
  importUserData: (data: Partial<UserData>) => boolean;
  deleteAllUserData: (groups: GroupData[]) => Promise<boolean>;
  signOut: () => Promise<void>;
};

export const assignDefaultsToUserData = (data: object): UserData => {
  const userData: UserData = {
    consecutiveVisits: 1,
    showTags: false,
    hideDifficulty: false,
    hideModules: false,
    showIgnored: true,
    wrapCode: true,
    divisionTableQuery: {
      division: '',
      season: '',
    },
    problemListPages: {},
    lang: 'cpp',
    lastViewedModule: '',
    lastVisitDate: new Date().getTime(),
    numPageviews: 0,
    pageviewsPerDay: {},
    theme: 'system',
    userProgressOnModules: {},
    userProgressOnModulesActivity: [],
    userProgressOnProblems: {},
    userProgressOnProblemsActivity: [],
    userProgressOnResources: {},
    ...data,
  };
  return {
    ...userData,
    userProgressOnModules: renameLegacyStatuses(userData.userProgressOnModules),
    userProgressOnModulesActivity: userData.userProgressOnModulesActivity?.map(
      activity => ({
        ...activity,
        moduleProgress: renameLegacyStatus(activity.moduleProgress),
      })
    ),
    userProgressOnProblems: renameLegacyStatuses(
      userData.userProgressOnProblems
    ),
    userProgressOnProblemsActivity:
      userData.userProgressOnProblemsActivity?.map(activity => ({
        ...activity,
        problemProgress: renameLegacyStatus(activity.problemProgress),
      })),
    userProgressOnResources: renameLegacyStatuses(
      userData.userProgressOnResources
    ),
  };
};

// localstorage key for theme. We need this to set light / dark theme the moment the page loads.
export const themeKey = 'guide:userData:theme';

const LOCAL_STORAGE_KEY = 'guide:userData:v100';

// Todo figure out why we even need defaults
export const UserDataContext = createContext<UserDataContextAPI>({
  userData: assignDefaultsToUserData({}),
  updateUserData: _ => {},
  signOut: () => Promise.resolve(),
  firebaseUser: null,
  forceFirebaseUserRerender: () => {},
  importUserData: _ => false,
  deleteAllUserData: _ => Promise.resolve(false),
  isLoaded: true,
});

export const UserDataProvider = ({
  children,
}: {
  children: ReactNode;
}): JSX.Element => {
  const firebaseApp = useFirebaseApp();
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userData, setUserData] = React.useReducer(
    (prevState: UserData, updates: Partial<UserData>): UserData => {
      if (updates.lang && prevState.lang !== updates.lang) {
        updateLangURL(updates.lang);
      }
      if (updates.theme && prevState.theme !== updates.theme) {
        localStorage.setItem(themeKey, JSON.stringify(updates.theme));
      }
      return { ...prevState, ...updates };
    },
    null,
    () => {
      // These initial values are what's used during the initial SSG render
      return assignDefaultsToUserData({
        lang: 'showAll',
      });
    }
  );
  const [isLoaded, setIsLoaded] = useState<boolean>(false);
  const numPendingFirebaseWritesRef = useRef(0);

  // Show a message warning the user their data isn't saved
  // if they try to exit the page before firebase finishes writing
  React.useEffect(() => {
    function beforeUnloadListener(this: Window, ev: BeforeUnloadEvent) {
      if (numPendingFirebaseWritesRef.current !== 0) {
        ev.preventDefault();
        return (ev.returnValue = '');
      }
    }
    addEventListener('beforeunload', beforeUnloadListener, { capture: true });
    return () => {
      removeEventListener('beforeunload', beforeUnloadListener, {
        capture: true,
      });
    };
  }, []);

  // Listen for firebase user sign in / sign out
  useFirebaseApp(firebase => {
    // For the very first firestore data read, we should set the language property
    // to whatever the URL query param is
    let shouldUseLangQueryParam = true;

    const auth = getAuth(firebase);
    let snapshotUnsubscribe: null | (() => void) = null;
    const authUnsubscribe = onAuthStateChanged(auth, user => {
      if (snapshotUnsubscribe) {
        snapshotUnsubscribe();
        snapshotUnsubscribe = null;
      }

      if (user == null) setIsLoaded(true);
      else setIsLoaded(false);
      setFirebaseUser(user);

      // If the user is signed in, sync remote data with local data
      if (user) {
        const userDoc = doc(getFirestore(firebaseApp), 'users', user.uid);

        snapshotUnsubscribe = onSnapshot(userDoc, {
          next: snapshot => {
            const data = snapshot.data();
            if (!data) {
              // sync all local data with firebase if the firebase account doesn't exist yet
              // other APIs use updateDoc() so we need to initialize it with *something*
              setDoc(
                userDoc,
                {
                  ...userData,

                  // this is to prevent us from accidentally overriding the user data
                  // firebase security rules will have a check to make sure that this is actually the first time
                  // the user has logged in. occasionally, with poor internet, firebase will glitch and
                  // we will accidentally override user data.
                  // see https://github.com/cpinitiative/usaco-guide/issues/534
                  CREATING_ACCOUNT_FOR_FIRST_TIME: serverTimestamp(),
                },
                { merge: true }
              );
            } else {
              const newUserData = assignDefaultsToUserData(data);
              if (shouldUseLangQueryParam) {
                const urlLang = getLangFromUrl();
                if (urlLang) {
                  newUserData.lang = urlLang;
                }
              }
              localStorage.setItem(
                LOCAL_STORAGE_KEY,
                JSON.stringify(newUserData)
              );
              debouncedSetUserData(newUserData); // Use debounced version here
            }

            shouldUseLangQueryParam = false;
            setIsLoaded(true);
          },
          error: error => {
            toast.error(error.message);
          },
        });
      }
    });
    return () => {
      authUnsubscribe();
      if (snapshotUnsubscribe) snapshotUnsubscribe();
    };
  });

  const initializeFromLocalStorage = (
    { useURLLang } = { useURLLang: true }
  ) => {
    let localStorageData: Partial<UserData>;
    try {
      localStorageData = JSON.parse(
        localStorage.getItem(LOCAL_STORAGE_KEY) ?? '{}'
      );
    } catch (_e) {
      localStorageData = {};
    }

    if (useURLLang) {
      const urlLang = getLangFromUrl();
      if (urlLang) {
        localStorageData.lang = urlLang;
      }
    }

    const actualUserData = assignDefaultsToUserData(localStorageData);

    // We should write back to local storage if either URL lang changed,
    // or if some defaults were assigned. But being lazy, let's just
    // write back all the time.
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(actualUserData));

    debouncedSetUserData(actualUserData); // Use debounced version here too
  };

  // initialize from localstorage
  React.useEffect(() => {
    runMigration();
    initializeFromLocalStorage();
    // todo: does this actually run before isLoaded is set to true?
  }, []);

  // Add debouncing to prevent excessive Firebase updates
  const debouncedSetUserData = useMemo(
    () => debounce(data => setUserData(data), 100),
    []
  );

  /**
   * CREATING_ACCOUNT_FOR_FIRST_TIME should never change once the user doc
   * exists (see https://github.com/cpinitiative/usaco-guide/issues/534), so
   * when overwriting the user doc with setDoc() we need to carry it over.
   *
   * Read it from the existing Firestore doc rather than from local userData:
   * local userData may not have it (e.g. if it was loaded from localStorage or
   * replaced by imported data), and passing `undefined` to setDoc() throws
   * "Unsupported field value: undefined" (#6280). Older accounts may not have
   * the field at all, in which case it's omitted.
   */
  const getCreatingAccountForFirstTimeField = async (
    user: User
  ): Promise<{ CREATING_ACCOUNT_FOR_FIRST_TIME?: unknown }> => {
    const snapshot = await getDoc(
      doc(getFirestore(firebaseApp), 'users', user.uid)
    );
    const value = snapshot.data()?.CREATING_ACCOUNT_FOR_FIRST_TIME;
    return value === undefined
      ? {}
      : { CREATING_ACCOUNT_FOR_FIRST_TIME: value };
  };

  const userDataAPI: UserDataContextAPI = {
    userData,

    firebaseUser,
    /**
     * Forces anything that depends on firebaseUser to rerender.
     * Sometimes, such as when we just linked a Github account to a Google account,
     * firebaseUser changes, but React doesn't know about the change so it doesn't rerender.
     * This function forces React to update firebaseUser and trigger any rerenders
     * that might be necessary. This function is used in SignInModal.tsx,
     * when someone links a Google or Github account, causing firebaseUser to change,
     * but onAuthStateChanged doesn't rereun.
     */
    forceFirebaseUserRerender: () => {
      // todo: test to see whether this actually works lol
      setFirebaseUser(getAuth(firebaseApp).currentUser);
    },

    isLoaded,

    updateUserData: React.useCallback(
      updateFunc => {
        if (!isLoaded) {
          throw new Error(
            'updateUserData() can only be called after user data has been loaded.'
          );
        }

        // In the localStorage path, this is guaranteed the latest copy of the data
        // In the firestore path, this is probably still the latest copy of the data,
        // since any time firestore updates, it writes to localStorage.
        const latestUserData = JSON.parse(
          // Since we write valid user data to local storage every time the page loads,
          // just assume reading will be valid. If it isn't, the user can always reload
          // the page to get a working version of user data.

          localStorage.getItem(LOCAL_STORAGE_KEY)!
        );

        if (firebaseUser) {
          // user is signed in to firebase, do the firebase update path
          const userDoc = doc(
            getFirestore(firebaseApp),
            'users',
            firebaseUser.uid
          );

          const changes = updateFunc(latestUserData).firebaseUpdate;
          const firebaseUpdatePromise = updateDoc(userDoc, changes);

          numPendingFirebaseWritesRef.current++;
          firebaseUpdatePromise
            .catch(err => {
              console.error('Failed to sync to server', changes);
              console.error(err);
              toast.error(
                'Failed to sync to server: ' +
                  err +
                  '. Please submit an error report on GitHub with developer console messages.',
                {
                  duration: Infinity,
                }
              );
            })
            .finally(() => {
              numPendingFirebaseWritesRef.current--;
            });

          // After this update finishes, we don't have to do anything -- our
          // onSnapshot listener will automatically be called with the updated data
          // Also, firestore has optimistic updates, so the user will see changes immediately
        } else {
          // user isn't signed in, do the localStorage update path
          const newUserData = {
            ...latestUserData,
            ...updateFunc(latestUserData).localStorageUpdate,
          };

          localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(newUserData));

          debouncedSetUserData(newUserData); // Use debounced version here
        }
      },
      [firebaseApp, setUserData, isLoaded, !!firebaseUser]
    ),

    signOut: (): Promise<void> => {
      return signOut(getAuth(firebaseApp)).then(() => {
        localStorage.removeItem(LOCAL_STORAGE_KEY);
        initializeFromLocalStorage({ useURLLang: false });
      });
    },

    importUserData: (data: Partial<UserData>): boolean => {
      if (
        !confirm(
          'Import user data (beta)? All existing data will be lost. Make sure to back up your data before proceeding.'
        )
      ) {
        return false;
      }

      const updatedData = assignDefaultsToUserData(data);
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updatedData));
      debouncedSetUserData(updatedData); // Use debounced version here
      if (firebaseUser) {
        // Never take CREATING_ACCOUNT_FOR_FIRST_TIME from the imported file;
        // it's copied over from the existing Firebase doc instead.

        const { CREATING_ACCOUNT_FOR_FIRST_TIME: _, ...importedData } =
          data as any;
        const userDoc = doc(
          getFirestore(firebaseApp),
          'users',
          firebaseUser.uid
        );
        getCreatingAccountForFirstTimeField(firebaseUser)
          .then(creatingAccountField =>
            setDoc(userDoc, {
              ...importedData,
              ...creatingAccountField,
            })
          )
          .catch(err => {
            console.error(err);
            alert(
              `importUserData: Error setting firebase doc. Check console for details.`
            );
          });
      }
      return true;
    },

    deleteAllUserData: async (groups: GroupData[]): Promise<boolean> => {
      if (
        !confirm(
          'Delete all user data? This will permanently remove your progress and settings. This cannot be undone.'
        ) ||
        prompt('Are you REALLY sure? Please type "Yes I am sure"')
          ?.trim()
          .toLowerCase() !== 'yes i am sure'
      ) {
        return false;
      }

      const emptyUserData = assignDefaultsToUserData({});

      try {
        if (firebaseUser) {
          const db = getFirestore(firebaseApp);
          const leaveGroup = httpsCallable(
            getFunctions(firebaseApp),
            'groups-leave'
          );
          const uniqueGroups = Array.from(
            new Map(groups.map(g => [g.id, g])).values()
          );

          const deleteGroup = async (groupId: string) => {
            const firestore = getFirestore(firebaseApp);
            // oops this batch should really be a transaction todo
            const refs = [];

            const posts = await getDocs(
              collection(firestore, 'groups', groupId, 'posts')
            );
            posts.docs.forEach(doc => refs.push(doc.ref));
            await Promise.all(
              posts.docs.map(async doc => {
                const problems = await getDocs(
                  collection(
                    firestore,
                    'groups',
                    groupId,
                    'posts',
                    doc.id,
                    'problems'
                  )
                );
                problems.docs.forEach(doc => refs.push(doc.ref));
                await Promise.all(
                  problems.docs.map(async problemDoc => {
                    const submissions = await getDocs(
                      collection(
                        firestore,
                        'groups',
                        groupId,
                        'posts',
                        doc.id,
                        'problems',
                        problemDoc.id,
                        'submissions'
                      )
                    );
                    submissions.docs.forEach(doc => refs.push(doc.ref));
                  })
                );
              })
            );

            const leaderboard = await getDocs(
              collection(firestore, 'groups', groupId, 'leaderboard')
            );
            leaderboard.docs.forEach(doc => refs.push(doc.ref));

            refs.push(doc(firestore, 'groups', groupId));

            for (let i = 0; i < refs.length; i += 500) {
              const batch = writeBatch(firestore);

              refs.slice(i, i + 500).forEach(ref => {
                batch.delete(ref);
              });

              await batch.commit();
            }
          };

          const ownedGroups = uniqueGroups.filter(
            group =>
              group.ownerIds.length === 1 &&
              group.ownerIds.includes(firebaseUser.uid)
          );

          if (ownedGroups.length > 0) {
            const ownedGroupNames = ownedGroups
              .map(group => group.name)
              .join('\n');

            if (
              !confirm(
                `You are the owner of the following group(s):\n${ownedGroupNames}\nTransfer these groups to another person or they will be deleted.\nClick OK to delete these groups anyway, or Cancel to stop.`
              )
            ) {
              return false;
            }
          }

          const ownedGroupIds = new Set(ownedGroups.map(group => group.id));

          await Promise.all([
            ...uniqueGroups
              .filter(group => !ownedGroupIds.has(group.id))
              .map(async group => {
                const result = (await leaveGroup({ groupId: group.id }))
                  .data as never as
                  | { success: true }
                  | { success: false; errorCode: string };

                if (result.success !== true) {
                  throw new Error('Error: ' + result.errorCode);
                }
              }),

            ...ownedGroups.map(group => deleteGroup(group.id)),
          ]);

          await setDoc(doc(db, 'users', firebaseUser.uid), {
            ...emptyUserData,
            ...(await getCreatingAccountForFirstTimeField(firebaseUser)),
          });
        }

        localStorage.removeItem(LOCAL_STORAGE_KEY);
        localStorage.removeItem(themeKey);

        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(emptyUserData));
        debouncedSetUserData(emptyUserData);

        toast.success('Deleted all user data.');
        return true;
      } catch (err) {
        console.error(err);
        toast.error('Failed to delete user data.');
        return false;
      }
    },
  };

  return (
    <UserDataContext.Provider value={userDataAPI}>
      <UserPermissionsContextProvider>
        {children}
      </UserPermissionsContextProvider>
    </UserDataContext.Provider>
  );
};

export const useUserData = (): UserData => {
  const userData = React.useContext(UserDataContext).userData;
  if (!userData) {
    throw new Error("userData was null, but it shouldn't be");
  }
  return userData;
};

export const useUpdateUserData = () => {
  return React.useContext(UserDataContext).updateUserData;
};

export const useFirebaseUser = () => {
  return React.useContext(UserDataContext).firebaseUser;
};

export const useIsUserDataLoaded = () => {
  return React.useContext(UserDataContext).isLoaded;
};

export const useForceFirebaseUserRerender = () => {
  return React.useContext(UserDataContext).forceFirebaseUserRerender;
};

export const useSignOutAction = () => {
  return React.useContext(UserDataContext).signOut;
};

export const useImportUserDataAction = () => {
  return React.useContext(UserDataContext).importUserData;
};

export const useDeleteAllUserDataAction = () => {
  return React.useContext(UserDataContext).deleteAllUserData;
};
