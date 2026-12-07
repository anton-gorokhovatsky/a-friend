const scope = new URL(self.registration.scope);
const fingerprintPattern = /^[a-f0-9]{64}$/;

function isCabinetTab(client) {
  if (!client || client.type !== 'window' ||
      (client.frameType !== 'top-level' && client.frameType !== 'auxiliary')) return false;
  const url = new URL(client.url);
  return url.origin === scope.origin && url.pathname.startsWith(scope.pathname);
}

async function otherCabinetTabs(source) {
  const tabs = await self.clients.matchAll({ type: 'window' });
  return tabs.filter(tab => tab.id !== source.id && isCabinetTab(tab));
}

async function connectTabs(source, reply) {
  try {
    const ports = [];
    for (const tab of await otherCabinetTabs(source)) {
      const pair = new MessageChannel();
      tab.postMessage({ type: 'offer-session' }, [pair.port1]);
      ports.push(pair.port2);
    }
    // Only the two selected tabs hold the linked ports. This worker never receives their tokens.
    reply.postMessage({ type: 'session-tabs' }, ports);
  } finally {
    reply.close();
  }
}

async function notifyTabs(source, fingerprint) {
  for (const tab of await otherCabinetTabs(source)) {
    tab.postMessage({ type: 'session-ended', fingerprint });
  }
}

self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('message', event => {
  const { source, data, ports } = event;
  if (!isCabinetTab(source)) {
    for (const port of ports) port.close();
    return;
  }
  if (data?.type === 'connect-session' && ports.length === 1) {
    event.waitUntil(connectTabs(source, ports[0]));
  } else if (data?.type === 'end-session' && typeof data.fingerprint === 'string' &&
             fingerprintPattern.test(data.fingerprint)) {
    event.waitUntil(notifyTabs(source, data.fingerprint));
  }
});
