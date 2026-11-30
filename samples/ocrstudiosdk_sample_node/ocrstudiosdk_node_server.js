const path = require('path');
const express = require('express');
const multer = require('multer');

const OCRSTUDIOSDK = require('../../bin/nodeocrstudiosdk.node');

const app = express();
const upload = multer({ dest: 'uploads/' });

const configPath = process.argv[2];
const signature = '{put_your_personalized_signature_from_doc_README.md}';

if (!configPath) {
  console.error('Usage: node ocrstudiosdk_node_server.js <config_path>');
  process.exit(1);
}

function createInstance() {
  return OCRSTUDIOSDK.OCRStudioSDKInstance.CreateFromPath(configPath,JSON.stringify({
      enable_lazy_initialization: false,
      enable_delayed_initialization: true,
      initialization_num_threads: 1
    })
  );
}

const instance = createInstance();

function createSession(targetMask) {

  const sessionParams = JSON.stringify({
    session_type: 'document_recognition',
    target_group_type: 'default',
    target_masks: targetMask,
    output_modes: [
      'character_alternatives',
      'field_geometry'
    ],
    options: {
      sessionTimeout: '5.0',
      extractTemplateImages: 'true'
    }
  });

  return instance.CreateSession(signature, sessionParams);
}

function resultToJson(result) {
  const out = {
    isFinal: result.AllTargetsFinal(),
    targets: []
  };

  for (let i = 0; i < result.TargetsCount();++i) {
    const target = result.TargetByIndex(i);

    const targetDescription = JSON.parse(target.Description());

    const targetOut = {
      description: targetDescription,
      textFields: [],
      imageFields: []    
    };

    for (let it = target.ItemsBegin('string'); !it.IsEqualTo(target.ItemsEnd('string'));it.Step()) {
      const field = JSON.parse(it.Item().Description());
      targetOut.textFields.push(field);
      const quad = field.field_geometry?.quad;
    }

    for (
      let it = target.ItemsBegin('image');
      !it.IsEqualTo(target.ItemsEnd('image'));
      it.Step()
    ) {
      const item = it.Item();
      const image = item.Image();

      targetOut.imageFields.push({
        name: item.Name(),
        width: image.Width(),
        height: image.Height()
      });
    }

    out.targets.push(targetOut);
  }

  return out;
}

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(express.static(__dirname));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'ocrstudiosdk_node_index.html'));
});

app.get('/target-masks', (req, res) => {
  try {
    const description = JSON.parse(instance.Description());

    const targetMasks = [];

    for (const group of description.target_groups || []) {
      for (const targetMask of group.targets || []) {
        if (!targetMasks.includes(targetMask))
          targetMasks.push(targetMask);
      }
    }

    targetMasks.sort();

    res.json(targetMasks);
  } catch (e) {

    console.error(e);
    res.status(500).json({
      error: String(e && e.message ? e.message : e)
    });
  }
});

app.post(
  '/recognize',
  upload.single('image'),
  (req, res) => {
    let session = null;

    try {
      if (!req.file)
        throw new Error('Image is required');

      const targetMask = req.body.targetMask;
      if (!targetMask)
        throw new Error('targetMask is required');

      session = createSession(targetMask);
      const image =OCRSTUDIOSDK.OCRStudioSDKImage.CreateFromFile(req.file.path);
      session.ProcessImage(image);
      const result = session.CurrentResult();

      res.json(
        resultToJson(result)
      );

    } catch (e) {
      console.error(e);

      res.status(500).json({
        error: String( e && e.message ? e.message : e )
      });

    } finally {
      session?.Reset();
    }
  }
);

app.listen(3000, () => {
  console.log('OCRStudioSDK version:', OCRSTUDIOSDK.OCRStudioSDKInstance.LibraryVersion());
  console.log('Open http://localhost:3000');
});
