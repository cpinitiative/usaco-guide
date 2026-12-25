import { ProblemSubmissionResult } from '../../../models/groups/problem';
import TestCaseResult from './TestCaseResult';

const OnlineJudgeSubmission = ({
  submission,
}: {
  submission: ProblemSubmissionResult;
}): JSX.Element => {
  return (
    <div>
      <div>
        {submission.status === 'compiling' && 'Compiling in progress...'}
        {submission.status === 'executing' && 'Grading in progress...'}
        {submission.status === 'done' &&
          (submission.verdict === 'CE'
            ? 'Compilation Error'
            : submission.verdict === 'IE'
              ? 'Internal Error: ' +
                submission.message +
                ' ' +
                submission.debugData
              : 'Done')}
      </div>
      {submission.verdict !== 'IE' && (
        <>
          {submission.status === 'done' && submission.verdict !== 'AC' && (
            <p>
              Common issues: If the problem statement names an output file, such
              as paint.out, only what your program writes to that file counts.
              Java users should make their class public or name it Main.
            </p>
          )}
          {submission.verdict === 'CE' && (
            <pre className="overflow-auto text-red-800 dark:text-red-200">
              {submission.message}
            </pre>
          )}
          {submission.verdict !== 'CE' && (
            <div>
              {submission.testCases.map((tc, i) => (
                <TestCaseResult
                  data={tc}
                  tcNum={i + 1}
                  key={submission.submissionID + '_' + i}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default OnlineJudgeSubmission;
