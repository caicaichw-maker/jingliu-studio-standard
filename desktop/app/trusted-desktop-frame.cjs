'use strict';

function matchesDesktopOrigin(url, origin) {
  try {
    const actual = new URL(url), expected = new URL(origin);
    if (actual.origin === 'null' || expected.origin === 'null') return false;
    if (actual.origin === expected.origin) return true;
    const loopback = new Set(['localhost', '127.0.0.1']);
    return actual.protocol === 'http:' && expected.protocol === 'http:' &&
      loopback.has(actual.hostname) && loopback.has(expected.hostname) && actual.port === expected.port;
  } catch { return false; }
}

function trustedDesktopFrame(event, window, origin) {
  if (!window || window.isDestroyed?.() || event.sender !== window.webContents ||
      !event.senderFrame || event.senderFrame !== window.webContents.mainFrame) return false;
  return matchesDesktopOrigin(event.senderFrame.url, origin);
}

module.exports = { trustedDesktopFrame, matchesDesktopOrigin };
