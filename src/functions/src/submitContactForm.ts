import axios from 'axios';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { githubIssueToken } from './secrets';

if (getApps().length === 0) {
  initializeApp();
}

interface SubmitContactFormRequest {
  name: string;
  email: string;
  moduleName?: string;
  url?: string;
  lang?: string;
  topic: string;
  message: string;
}

const submitContactForm = onCall<SubmitContactFormRequest>(
  { secrets: [githubIssueToken] },
  async request => {
    const { name, email, moduleName, url, lang, topic, message } =
      request.data ?? {};

    if (!name || !topic || !message || !email) {
      throw new HttpsError(
        'invalid-argument',
        'One or more required arguments were not passed.'
      );
    }

    const body =
      `Someone submitted the contact form!\n\n` +
      `**URL**: ${url}\n` +
      `**Module**: ${moduleName ? moduleName : 'None'}\n` +
      `**Topic**: ${topic}\n` +
      `**Message**: \n${message}`;

    const key = githubIssueToken.value();
    const githubAPI = axios.create({
      baseURL: 'https://api.github.com',
      auth: {
        username: 'maggieliu05',
        password: key,
      },
    });

    const labels: string[] = [];
    if (
      topic.includes('Mistake') ||
      topic.includes('Unclear Explanation') ||
      topic.includes('Request')
    ) {
      labels.push('content', 'good first issue');
    }
    if (topic.includes('Website Bug')) {
      labels.push('website', 'bug');
    }
    if (topic.includes('Suggestion')) {
      labels.push('enhancement');
    }

    let title = `Contact Form Submission - ${topic}`;
    if (moduleName) {
      title += ` (${moduleName})`;
    }

    const createdIssue = await githubAPI.post(
      '/repos/cpinitiative/usaco-guide/issues',
      {
        title,
        body,
        labels,
      }
    );

    await getFirestore().collection('contactFormSubmissions').add({
      name,
      email,
      moduleName,
      url,
      lang,
      topic,
      message,
      issueNumber: createdIssue.data.number,
    });

    return createdIssue.data.html_url;
  }
);

export default submitContactForm;
