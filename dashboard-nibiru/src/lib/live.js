const GATEWAY_URL = "ws://localhost:8787";
const RECONNECT_DELAY_MS = 2000;

export function connectLive(receive, showStatus) {
  let socket;
  let reconnectTimer;
  const open = () => {
    socket = new WebSocket(GATEWAY_URL);
    socket.onopen = () => showStatus("conectat");
    socket.onmessage = (event) => receive(JSON.parse(event.data));
    socket.onclose = () => {
      showStatus("deconectat");
      reconnectTimer = setTimeout(open, RECONNECT_DELAY_MS);
    };
  };
  open();
  return () => {
    clearTimeout(reconnectTimer);
    socket.onclose = null;
    socket.close();
  };
}
