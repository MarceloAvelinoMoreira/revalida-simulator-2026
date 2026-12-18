'use strict';
/* Pure, lossless fallback formatter: every source line is retained. */
((root) => {
  function parse(text) {
    const result = []; let current;
    for (const line of text.split('\n')) {
      const value = line.trim();
      if (!value) { current = null; continue; }
      const kind = /^•/.test(value) ? 'bullet' : /^\d+\.\s/.test(value) && value.length < 180 ? 'heading' : 'paragraph';
      if (kind !== 'paragraph' || !current || current.kind === 'heading') {
        current = {kind, spans:[{text:value}]}; result.push(current);
      } else current.spans.push({text:' ' + value});
    }
    return result;
  }
  if (typeof module === 'object' && module.exports) module.exports = {parse};
  else root.TrilhasFormat = {parse};
})(typeof window === 'object' ? window : globalThis);
