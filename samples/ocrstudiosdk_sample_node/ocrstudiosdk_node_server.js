const path = require('path');
const express = require('express');
const multer = require('multer');
const { Worker, MessageChannel } = require('worker_threads');

const app = express();
const upload = multer({ dest: 'uploads/' });

const configPath = process.argv[2];

if (!configPath) {
  console.error('Usage: node ocrstudiosdk_node_server.js <config_path>');
  process.exit(1);
}

const worker = new Worker(path.join(__dirname, 'ocrstudiosdk_node_recognition_worker.js'), {
  workerData: { configPath, activationUrl: process.env.ACTIVATION_URL }
});

const ask = (message) => new Promise((resolve, reject) => {
  const { port1, port2 } = new MessageChannel();
  port1.once('message', m => {
    port1.close();
    m.ok ? resolve(m) : reject(new Error(m.error));
  });
  worker.postMessage({ ...message, port: port2 }, [port2]);
});

app.use(express.static(__dirname, {
    index: 'ocrstudiosdk_node_index.html'
}));

app.get('/target-masks', async (req, res) => {
  try {
    const m = await ask({ type: 'targetMasks' });
    res.json(m.masks);
  } catch (e) {
    console.error(e);
    res.status(500).json({
      error: String(e && e.message ? e.message : e)
    });
  }
});

app.post('/recognize', upload.single('image'), async (req, res) => {
  try {
    if (!req.file)
      throw new Error('Image is required');

    const targetMask = req.body.targetMask;
    if (!targetMask)
      throw new Error('targetMask is required');

    const m = await ask({ filePath: req.file.path, targetMask });
    res.json(m.json);
  } catch (e) {
    console.error(e);
    res.status(500).json({
      error: String(e && e.message ? e.message : e)
    });
  }
});

app.listen(3000, () => {
  console.log('Open http://localhost:3000');
});
