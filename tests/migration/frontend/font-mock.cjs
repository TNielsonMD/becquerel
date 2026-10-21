// Next-supported test font transport. Never shipped as application configuration.
module.exports = new Proxy({}, { get(_target, input) {
  const family = new URL(input).searchParams.get('family').split(':')[0];
  return `/* latin */\n@font-face { font-family: '${family}'; font-style: normal; font-weight: 400; font-display: swap; src: url(https://font-test.invalid/synthetic.woff2) format('woff2'); unicode-range: U+0000-00FF; }`;
} });
