let timerId = null;

self.onmessage = event => {
  clearInterval(timerId);
  timerId = null;
  if (event.data.type === "start") {
    timerId = setInterval(() => self.postMessage(0), 1000 / event.data.fps);
  }
};
