/*eslint-disable */
'use strict';

import { visit } from 'unist-util-visit';
import { expandCodeSnips } from './code-snips.js';
// const nodeToString = require('hast-util-to-string');

export default options => {
  options = options || {};

  return tree => {
    visit(tree, 'element', visitor);
  };

  function visitor(node, index, parent) {
    if (!parent || parent.tagName !== 'pre' || node.tagName !== 'code') {
      return;
    }
    if (node.children.length !== 1) {
      throw 'Expected only one child for a code block';
    }
    node.children[0].value = expandCodeSnips(node.children[0].value).code;
  }
};
