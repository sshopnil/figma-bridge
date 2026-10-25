const http = require('http');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 9005;

// Pending execution requests keyed by message ID
const pendingRequests = new Map();
let clientCounter = 0;

// WebSocket Server
const wss = new WebSocketServer({ noServer: true });

wss.on('connection', (ws) => {
  ws.clientId = 'tab_' + (++clientCounter);
  ws.connectedAt = new Date().toISOString();
  console.log(`⚡ Figma plugin connected: ${ws.clientId}`);

  ws.on('message', (rawMsg) => {
    try {
      const data = JSON.parse(rawMsg.toString());
      if (data.id && pendingRequests.has(data.id)) {
        const req = pendingRequests.get(data.id);
        req.responses.push({
          clientId: ws.clientId,
          ...data
        });

        if (req.responses.length >= req.expectedCount) {
          clearTimeout(req.timer);
          pendingRequests.delete(data.id);
          req.resolve(req.responses);
        }
      }
    } catch (e) {
      console.error('Error handling WS message:', e);
    }
  });

  ws.on('close', () => {
    console.log(`🔌 Figma plugin disconnected: ${ws.clientId}`);
  });
});

// HTTP Server
const server = http.createServer((req, res) => {
  // Enable CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  if (req.method === 'GET' && req.url === '/status') {
    const activeClients = Array.from(wss.clients).filter(c => c.readyState === 1);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({
      status: 'ok',
      connected: activeClients.length > 0,
      clientsCount: activeClients.length,
      clients: activeClients.map(c => ({
        clientId: c.clientId,
        connectedAt: c.connectedAt
      }))
    }));
  }

  if (req.method === 'POST' && req.url === '/execute') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', async () => {
      try {
        const payload = JSON.parse(body);
        const script = payload.script || payload.code;

        if (!script) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ success: false, error: 'Missing "script" parameter' }));
        }

        const openClients = Array.from(wss.clients).filter(c => c.readyState === 1);
        if (openClients.length === 0) {
          res.writeHead(503, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({
            success: false,
            error: 'No active Figma plugin connection found. Open the "Antigravity Live Canvas Bridge" plugin in Figma.'
          }));
        }

        let targetClients = openClients;
        if (payload.clientId && payload.clientId !== 'all') {
          targetClients = openClients.filter(c => c.clientId === payload.clientId);
          if (targetClients.length === 0) {
            res.writeHead(404, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({ success: false, error: `Target client "${payload.clientId}" not found or disconnected.` }));
          }
        }

        const id = 'req_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
        const message = JSON.stringify({
          id,
          type: 'EXECUTE_SCRIPT',
          script
        });

        const responses = [];
        const executionPromise = new Promise((resolve, reject) => {
          const timer = setTimeout(() => {
            pendingRequests.delete(id);
            if (responses.length > 0) {
              resolve(responses);
            } else {
              reject(new Error('Execution timed out after 20 seconds'));
            }
          }, 20000);

          pendingRequests.set(id, {
            expectedCount: targetClients.length,
            responses,
            timer,
            resolve,
            reject
          });
        });

        // Send to target Figma clients
        for (const client of targetClients) {
          client.send(message);
        }

        try {
          const results = await executionPromise;
          res.writeHead(200, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({
            success: true,
            clientsCount: results.length,
            result: results.length === 1 ? results[0] : results,
            results: results
          }));
        } catch (execErr) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ success: false, error: execErr.message }));
        }
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ success: false, error: 'Invalid JSON: ' + err.message }));
      }
    });
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not found' }));
});

server.on('upgrade', (request, socket, head) => {
  wss.handleUpgrade(request, socket, head, (ws) => {
    wss.emit('connection', ws, request);
  });
});

server.listen(PORT, () => {
  console.log(`🚀 Figma Live Bridge Server running on http://localhost:${PORT} and ws://localhost:${PORT}`);
});
