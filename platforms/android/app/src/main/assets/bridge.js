(() => {
  const queue = [];
  let port;
  window.hzAndroid = { dispatch: message => port ? port.postMessage(message) : queue.push(message) };
  const bind = event => {
    if (event.data !== 'hz-native-channel' || event.ports.length !== 1 || event.source !== null) return;
    port = event.ports[0];
    port.onmessage = message => window.hzAndroidReply?.(JSON.parse(message.data));
    queue.splice(0).forEach(message => port.postMessage(message));
    window.removeEventListener('message', bind);
  };
  window.addEventListener('message', bind);
})();
