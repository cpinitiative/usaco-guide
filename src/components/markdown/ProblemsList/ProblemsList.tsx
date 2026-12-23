import { Transition } from '@headlessui/react';
import { usePathname } from 'next/navigation';
import * as React from 'react';
import { Fragment } from 'react';
import { useMarkdownProblemLists } from '../../../context/MarkdownProblemListsContext';
import { useIsUserDataLoaded } from '../../../context/UserDataContext/UserDataContext';
import {
  useHideDifficultySetting,
  useProblemListPages,
  useSetProblemListPage,
  useShowTagsSetting,
} from '../../../context/UserDataContext/properties/simpleProperties';
import useIsPrinting from '../../../hooks/useIsPrinting';
import { ProblemInfo } from '../../../models/problem';
import { ListTable } from '../ListTable/ListTable';
import { DivisionProblemInfo } from './DivisionList/DivisionProblemInfo';
import ProblemsListHeader from './ProblemsListHeader';
import ProblemsListItem from './ProblemsListItem';
import ProblemsListPagination from './ProblemsListPagination';
import SuggestProblemRow from './SuggestProblemRow';

type ProblemsListProps =
  | {
      title?: string;
      children?: React.ReactNode;
      problems?: string;
      hideSuggestProblemButton?: boolean;
      /**
       * If set, the table is split into pages of this many problems. Problem
       * order is unchanged. Only supported for non-division tables.
       */
      pageSize?: number;
    }
  | {
      title?: string;
      children?: React.ReactNode;
      problems?: DivisionProblemInfo[]; // normally string; only DivisionProblemInfo[] when it's a division table
      division?: string; // only if is division table
      modules?: boolean; // only if is division table
    };
type AnnotatedProblemsListProps =
  | {
      isDivisionTable: false;
      tableName?: string;
      title?: string;
      children?: React.ReactNode;
      problems: ProblemInfo[];
      hideSuggestProblemButton?: boolean;
      pageSize?: number;
    }
  | {
      isDivisionTable: true;
      title?: string;
      children?: React.ReactNode;
      problems?: DivisionProblemInfo[]; // normally string; only DivisionProblemInfo[] when it's a division table
      division?: string; // only if is division table
      modules?: boolean; // only if is division table
    };
export function ProblemsList(unannotatedProps: ProblemsListProps): JSX.Element {
  const markdownProblems = useMarkdownProblemLists()!;
  let problems: ProblemInfo[] | DivisionProblemInfo[];
  if (typeof unannotatedProps.problems === 'string') {
    problems = markdownProblems.find(
      list => list.listId === unannotatedProps.problems
    )!.problems;
    if (!problems) {
      throw new Error(
        "Couldn't find the problem list with name " + unannotatedProps.problems
      );
    }
  } else {
    problems = unannotatedProps.problems as DivisionProblemInfo[];
  }
  const props: AnnotatedProblemsListProps = {
    ...unannotatedProps,
    ...(typeof unannotatedProps.problems === 'string'
      ? { tableName: unannotatedProps.problems }
      : {}),
    isDivisionTable: !(typeof unannotatedProps.problems === 'string'),
    problems,
  } as AnnotatedProblemsListProps;
  const showTags = useShowTagsSetting();
  const showDifficulty = !useHideDifficultySetting();

  const [problem, setProblem] = React.useState<ProblemInfo | null>(null);
  const [showModal, setShowModal] = React.useState(false);

  const shouldShowSolvePercentage =
    props.isDivisionTable &&
    props.problems!.some(problem => !!problem.percentageSolved);

  const path = usePathname();

  const tableId = `problemlist-${
    props.isDivisionTable === false
      ? props.tableName
      : 'division-' + props.division
  }`;

  // Pagination is opt-in via the `pageSize` prop, and only for non-division
  // tables (division tables are already filtered by division & season).
  const pageSize = props.isDivisionTable === false ? props.pageSize : undefined;
  const isPaginated = !!pageSize && props.problems!.length > pageSize;
  const numPages = isPaginated
    ? Math.ceil(props.problems!.length / pageSize!)
    : 1;
  const [page, setPage] = React.useState(0);
  // Set once we've jumped to the page containing the problem linked to by the
  // URL hash, so that we can scroll to it after that page has rendered.
  const [pendingHashScroll, setPendingHashScroll] = React.useState<
    string | null
  >(null);

  const problemsRef = React.useRef(props.problems);
  problemsRef.current = props.problems;

  // The list id alone isn't unique across the site -- every conclusion module
  // names its list "problems" -- so scope the remembered page to the module.
  const pageKey = `${path}|${
    props.isDivisionTable === false ? props.tableName : ''
  }`;
  const storedPages = useProblemListPages();
  const setStoredPage = useSetProblemListPage();
  const isUserDataLoaded = useIsUserDataLoaded();
  // Restoring only happens once, so that a slow write doesn't bounce the user
  // back to the page they just navigated away from.
  const hasSetPageRef = React.useRef(false);

  // User data isn't available on the first render, so the remembered page gets
  // restored once it loads.
  React.useEffect(() => {
    if (!isPaginated || hasSetPageRef.current) return;
    const storedPage = storedPages?.[pageKey];
    if (storedPage === undefined) return;
    hasSetPageRef.current = true;
    // The list may have shrunk since the page was remembered.
    setPage(Math.min(Math.max(storedPage, 0), numPages - 1));
  }, [isPaginated, storedPages, pageKey, numPages]);

  // Links to a specific problem (`#problem-<uniqueId>`) may point at a problem
  // that isn't on the first page, so switch to the page containing it. The
  // browser can't scroll to it on its own since it isn't rendered yet.
  React.useEffect(() => {
    if (!isPaginated) return;
    const goToHashedProblem = () => {
      const prefix = '#problem-';
      const hash = decodeURIComponent(window.location.hash);
      if (!hash.startsWith(prefix)) return;
      const uniqueId = hash.substring(prefix.length);
      const index = (problemsRef.current as ProblemInfo[]).findIndex(
        problem => problem.uniqueId === uniqueId
      );
      if (index === -1) return;
      // A deep link is more specific than the remembered page, so it wins.
      hasSetPageRef.current = true;
      setPage(Math.floor(index / pageSize!));
      setPendingHashScroll(`problem-${uniqueId}`);
    };
    goToHashedProblem();
    window.addEventListener('hashchange', goToHashedProblem);
    return () => window.removeEventListener('hashchange', goToHashedProblem);
  }, [isPaginated, pageSize]);

  React.useEffect(() => {
    if (!pendingHashScroll) return;
    document.getElementById(pendingHashScroll)?.scrollIntoView();
    setPendingHashScroll(null);
  }, [pendingHashScroll]);

  // Scrolling has to happen after the new page has been committed to the DOM,
  // otherwise a shorter page shifts the layout out from under us.
  const [pendingScrollToTable, setPendingScrollToTable] = React.useState(false);
  React.useEffect(() => {
    if (!pendingScrollToTable) return;
    document
      .getElementById(tableId)
      ?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    setPendingScrollToTable(false);
  }, [pendingScrollToTable, tableId]);

  const handlePageChange = (newPage: number) => {
    hasSetPageRef.current = true;
    setPage(newPage);
    setPendingScrollToTable(true);
    // updateUserData() throws if it's called before user data finishes loading.
    if (isUserDataLoaded) setStoredPage(pageKey, newPage);
  };

  const isPrinting = useIsPrinting();
  const shownProblems =
    isPaginated && !isPrinting
      ? props.problems!.slice(page * pageSize!, (page + 1) * pageSize!)
      : props.problems!;

  return (
    <>
      <ListTable
        id={tableId}
        header={
          <ProblemsListHeader
            showTags={showTags}
            showDifficulty={showDifficulty}
            isDivisionTable={props.isDivisionTable}
            showSolvePercentage={shouldShowSolvePercentage}
            showPlatinumSolvePercentageMessage={
              props.isDivisionTable
                ? props.division === 'Platinum'
                : (undefined as any)
            }
          />
        }
      >
        {props.isDivisionTable === true &&
          props.problems!.map((problem: DivisionProblemInfo) => {
            return (
              <ProblemsListItem
                key={problem.uniqueId}
                problem={problem}
                showTags={showTags}
                showDifficulty={showDifficulty}
                onShowSolutionSketch={problem => {
                  setProblem(problem);
                  setShowModal(true);
                }}
                isDivisionTable={props.isDivisionTable}
                modules={props.modules!}
                showPercent={shouldShowSolvePercentage}
              />
            );
          })}
        {props.isDivisionTable === false && (
          <>
            {(shownProblems as ProblemInfo[]).map((problem: ProblemInfo) => (
              <ProblemsListItem
                key={problem.uniqueId}
                problem={problem}
                showTags={showTags}
                showDifficulty={showDifficulty}
                onShowSolutionSketch={problem => {
                  setProblem(problem);
                  setShowModal(true);
                }}
                isDivisionTable={props.isDivisionTable}
                showPercent={shouldShowSolvePercentage}
              />
            ))}
            {!props.hideSuggestProblemButton &&
              path.includes('conclusion') &&
              page === numPages - 1 && (
                <SuggestProblemRow listName={props.tableName!} />
              )}
          </>
        )}
      </ListTable>

      {isPaginated && (
        <ProblemsListPagination
          page={page}
          numPages={numPages}
          numProblems={props.problems!.length}
          pageSize={pageSize!}
          onChange={handlePageChange}
        />
      )}

      <Transition show={showModal} as={Fragment}>
        <div className="fixed inset-x-0 bottom-0 z-10 px-4 pb-6 sm:inset-0 sm:flex sm:items-center sm:justify-center sm:p-0">
          <Transition
            show={showModal}
            as={Fragment}
            enter="ease-out duration-300"
            enterFrom="opacity-0"
            enterTo="opacity-100"
            leave="ease-in duration-200"
            leaveFrom="opacity-100"
            leaveTo="opacity-0"
          >
            <div className="fixed inset-0 transition-opacity">
              <div
                className="absolute inset-0 bg-gray-500 opacity-75"
                onClick={() => setShowModal(false)}
              />
            </div>
          </Transition>

          <Transition
            show={showModal}
            as={Fragment}
            enter="ease-out duration-300"
            enterFrom="opacity-0 translate-y-4 sm:translate-y-0 sm:scale-95"
            enterTo="opacity-100 translate-y-0 sm:scale-100"
            leave="ease-in duration-200"
            leaveFrom="opacity-100 translate-y-0 sm:scale-100"
            leaveTo="opacity-0 translate-y-4 sm:translate-y-0 sm:scale-95"
          >
            <div
              className="relative transform overflow-hidden rounded-lg bg-white px-4 pt-5 pb-4 shadow-xl transition-all sm:w-full sm:max-w-xl sm:p-6"
              role="dialog"
              aria-modal="true"
              aria-labelledby="modal-headline"
            >
              <div className="absolute top-0 right-0 hidden pt-4 pr-4 sm:block">
                <button
                  type="button"
                  className="text-gray-400 transition duration-150 ease-in-out hover:text-gray-500 focus:text-gray-500 focus:outline-hidden"
                  aria-label="Close"
                  onClick={() => setShowModal(false)}
                >
                  <svg
                    className="h-6 w-6"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              </div>
              {problem?.solution?.kind === 'sketch' && (
                <div className="sm:flex sm:items-start">
                  <div className="text-left">
                    <h3
                      className="text-lg leading-6 font-medium text-gray-900"
                      id="modal-headline"
                    >
                      Solution Sketch: {problem?.name}
                    </h3>
                    <div className="mt-4">
                      <p className="text-gray-700">{problem.solution.sketch}</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </Transition>
        </div>
      </Transition>
    </>
  );
}
