#!/usr/bin/env node

const http = require('http');
const fs = require('fs');

const args = process.argv.slice(2);
if (args.length === 0) {
  console.log('Usage: node cli.js "<javascript-code>" or node cli.js -f <file.js>');
  process.exit(1);
}

let script = '';
if (args[0] === '-f' && args[1]) {
  script = fs.readFileSync(args[1], 'utf8');
} else {
  script = args.join(' ');
}

const req = http.request('http://localhost:9005/execute', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json'
  }
}, (res) => {
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => {
    console.log(data);
  });
});

req.on('error', (err) => {
  console.error('Error connecting to bridge server:', err.message);
});

req.write(JSON.stringify({ script }));
req.end();
