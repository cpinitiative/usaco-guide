import * as React from 'react';
import { useReducer } from 'react';
import { useDropzone } from 'react-dropzone';
import {
  LANGUAGE_LABELS,
  useUserLangSetting,
} from '../../../context/UserDataContext/properties/simpleProperties';
import { useFirebaseUser } from '../../../context/UserDataContext/UserDataContext';
import { useActiveGroup } from '../../../hooks/groups/useActiveGroup';
import { usePostActions } from '../../../hooks/groups/usePostActions';
import {
  GroupProblemData,
  ProblemSubmissionResult,
} from '../../../models/groups/problem';
import { OnlineJudgeLanguage } from '../../../utils/onlineJudge';
import ButtonGroup from '../../ButtonGroup';
import TabIndentableTextarea from '../../elements/TabIndentableTextarea';
import OnlineJudgeSubmission from '../OnlineJudgeSubmission/OnlineJudgeSubmission';

// const ScoreInput = styled.input`
//   &::-webkit-outer-spin-button,
//   &::-webkit-inner-spin-button {
//     -webkit-appearance: none;
//     margin: 0;
//   }
//
//   /* Firefox */
//   &[type='number'] {
//     -moz-appearance: textfield;
//   }
// `;

export default function ProblemSubmissionInterface({
  problem,
}: {
  problem: GroupProblemData;
}) {
  const firebaseUser = useFirebaseUser();
  const lang = useUserLangSetting();
  type SubmissionInput = {
    sourceCode: string;
    language: OnlineJudgeLanguage;
  };
  const emptySubmission: SubmissionInput = {
    sourceCode: '',
    language: lang === 'showAll' ? 'cpp' : lang,
  };
  const [submission, editSubmission] = useReducer(
    (
      oldSubmission: SubmissionInput,
      updates: Partial<SubmissionInput>
    ): SubmissionInput => ({
      ...oldSubmission,
      ...updates,
    }),
    emptySubmission
  );
  const [submissionLink, setSubmissionLink] = React.useState('');
  const activeGroup = useActiveGroup();
  const { submitSolution, submitSubmissionLink } = usePostActions(
    activeGroup.activeGroupId!
  );

  const { getRootProps, getInputProps, open, isDragActive } = useDropzone({
    // Disable click and keydown behavior
    noClick: true,
    noKeyboard: true,
    maxFiles: 1,
    onDrop: ([file]) => {
      const fileReader = new FileReader();
      fileReader.readAsText(file, 'UTF-8');
      fileReader.onload = e => {
        e.target?.result &&
          editSubmission({
            sourceCode: e.target.result.toString(),
          });
      };
    },
  });

  const [submissionResult, setSubmissionResult] =
    React.useState<ProblemSubmissionResult | null>(null);
  const isGrading =
    submissionResult !== null && submissionResult.status !== 'done';

  if (activeGroup.activeUserId !== firebaseUser?.uid) {
    // this suggests the parent is viewing the child's account
    // or a group owner is viewing the group as a group member. either way
    // don't allow submissions.
    return (
      <p className="italic">
        Submission disabled while viewing another user's account.
      </p>
    );
  }

  // todo add ys?
  const cannotSubmit = !(
    problem.usacoGuideId?.startsWith('usaco') ||
    problem.usacoGuideId?.startsWith('cses')
  );

  if (cannotSubmit) {
    const handleSubmitLink = async e => {
      e.preventDefault();
      // prevent empty URL submission
      if (!submissionLink.trim()) {
        alert('Cannot submit empty URL');
        return;
      }
      await submitSubmissionLink(submissionLink, problem.postId, problem.id);
      setSubmissionLink('');
    };
    return (
      <div>
        <h2 className="text-xl font-medium text-gray-900 dark:text-gray-100">
          Submit Code
        </h2>
        <div className="mt-1 text-gray-900 dark:text-gray-300">
          Unfortunately, we don't support built-in code submissions for this
          problem yet. Submit this problem directly from the problem statement
          website, then paste the submission url below. For Codeforces problems,
          you may need to make a Codeforces account first.
        </div>
        <label htmlFor="submission-link" className="mt-4 block">
          Submission URL
        </label>
        <form onSubmit={handleSubmitLink}>
          <input
            id="submission-link"
            type="url"
            className="input p-2"
            value={submissionLink}
            onChange={e => setSubmissionLink(e.target.value)}
          />
          <button type="submit" className="btn mt-4">
            Submit
          </button>
        </form>
      </div>
    );
  }

  const handleSubmitSolution = async e => {
    e.preventDefault();
    if (isGrading) return;
    try {
      await submitSolution(
        {
          problemID: problem.usacoGuideId!,
          language: submission.language,
          sourceCode: submission.sourceCode,
        },
        problem.postId,
        problem.id,
        setSubmissionResult
      );
    } catch (error: any) {
      alert('Failed to submit solution: ' + error.message);
    }
  };

  return (
    <form onSubmit={handleSubmitSolution}>
      <div>
        <h2 className="text-xl font-medium text-gray-900 dark:text-gray-100">
          Submit Code
        </h2>
      </div>
      <div className="mt-1 text-sm text-gray-900 dark:text-gray-300">
        <>
          All problems submitted through this website can use standard
          input/output. If the problem statement names files, such as paint.in
          and paint.out, you can use those instead. When using Java, make your
          class public or name it Main. You can use{' '}
          <a
            href="https://ide.usaco.guide/"
            target="_blank"
            rel="noreferrer"
            className="underline"
          >
            ide.usaco.guide
          </a>{' '}
          to test your code online. Report any issues to{' '}
          <a
            href="mailto:classes@joincpi.org"
            target="_blank"
            rel="noreferrer"
            className="underline"
          >
            classes@joincpi.org
          </a>
          .
        </>
      </div>
      {submissionResult && (
        <div className="mt-4">
          <OnlineJudgeSubmission submission={submissionResult} />
        </div>
      )}
      <div className="mt-4">
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
          Language
        </label>
        <div className="mt-1">
          <ButtonGroup
            options={['cpp', 'java', 'py']}
            value={submission.language}
            onChange={lang =>
              editSubmission({
                language: lang,
              })
            }
            labelMap={LANGUAGE_LABELS}
          />
        </div>
      </div>
      <div className="mt-4" {...getRootProps()}>
        <input {...getInputProps()} />
        <TabIndentableTextarea
          rows={7}
          value={submission.sourceCode}
          onChange={e => editSubmission({ sourceCode: e.target.value })}
          className={`input font-mono${
            isDragActive ? 'border-blue-600 ring-1 ring-blue-600' : ''
          } p-2`}
          placeholder="Paste code, or drag and drop a file over this textbox."
          required
        />
      </div>
      <div className="mt-1 space-x-2 text-sm text-gray-500 dark:text-gray-400">
        If you'd prefer, you can also{' '}
        <button
          className="underline hover:text-gray-900"
          type="button"
          onClick={() => open()}
        >
          click here
        </button>{' '}
        to select a file.
      </div>
      <button type="submit" className="btn mt-4" disabled={isGrading}>
        {isGrading ? 'Grading...' : 'Submit Code'}
      </button>
    </form>
  );
}
