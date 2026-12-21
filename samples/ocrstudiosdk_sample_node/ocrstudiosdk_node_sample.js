const path = require('path');
const { Worker, MessageChannel } = require('worker_threads');

const imagePath = process.argv[2];
const configPath = process.argv[3];
const targetMask = process.argv[4] || '*';

if (!imagePath || !configPath) {
  console.log('Usage: node ocrstudiosdk_node_sample.js <image_path> <config_path> [target_mask]');
  process.exit(1);
}

const worker = new Worker(path.join(__dirname, 'ocrstudiosdk_node_recognition_worker.js'), {
  workerData: { configPath, activationUrl: process.env.ACTIVATION_URL }
});

worker.once('error', e => { console.error(e); process.exit(1); });

const { port1, port2 } = new MessageChannel();
port1.once('message', m => {
  port1.close();
  worker.terminate();
  if (!m.ok) { console.error(m.error); process.exit(1); }
  console.log(JSON.stringify(m.json, null, 2));
});
worker.postMessage({ filePath: imagePath, targetMask, port: port2 }, [port2]);
