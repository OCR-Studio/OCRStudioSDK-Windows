const { parentPort, workerData } = require('worker_threads');
const OCRSTUDIOSDK = require('../../bin/nodeocrstudiosdk.node');

const instance = OCRSTUDIOSDK.OCRStudioSDKInstance.CreateFromPath(
  workerData.configPath,
  JSON.stringify({
    enable_lazy_initialization: false,
    enable_delayed_initialization: true,
    initialization_num_threads: 1
  })
);

const signature = '{put_your_personalized_signature_from_doc_README.md}'.replace(/^["\']|["\']$/g, '');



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

  return instance.CreateSession(
    signature, 
    sessionParams
  );
}

function getTargetMasks() {
  const description = JSON.parse(instance.Description());
  const targetMasks = [];

  for (const group of description.target_groups || []) {
    for (const targetMask of group.targets || []) {
      if (!targetMasks.includes(targetMask))
        targetMasks.push(targetMask);
    }
  }

  return targetMasks.sort();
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

    for (let it = target.ItemsBegin('string'); !it.IsEqualTo(target.ItemsEnd('string')); it.Step()) {

      const field = JSON.parse(it.Item().Description());
      targetOut.textFields.push(field);
      const quad = field.field_geometry?.quad;
    }

    for (let it = target.ItemsBegin('image'); !it.IsEqualTo(target.ItemsEnd('image')); it.Step()) {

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

parentPort.on('message', async ({ type, filePath, targetMask, port }) => {
  if (type === 'targetMasks') {
    try {
      port.postMessage({ ok: true, masks: getTargetMasks() });
    } catch (e) {
      port.postMessage({ ok: false, error: String(e && e.message ? e.message : e) });
    } finally {
      port.close();
    }
    return;
  }

  let session = null;
  let image = null;

  try {
    session = createSession(targetMask);

    

    image = OCRSTUDIOSDK.OCRStudioSDKImage.CreateFromFile(filePath);
    session.ProcessImage(image);

    port.postMessage({ ok: true, json: resultToJson(session.CurrentResult()) });
  } catch (e) {
    port.postMessage({ ok: false, error: String(e && e.message ? e.message : e) });
  } finally {

    image?.Clear();

    if (session && !session.IsLocked()) session.Reset();
    port.close();
  }
});
