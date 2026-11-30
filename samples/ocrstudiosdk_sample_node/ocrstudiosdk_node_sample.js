const OCRSTUDIOSDK = require('../../bin/nodeocrstudiosdk.node');

const SIGNATURE = '{put_your_personalized_signature_from_doc_README.md}';

function createInstance(configPath) {
  return OCRSTUDIOSDK.OCRStudioSDKInstance.CreateFromPath(
    configPath,
    JSON.stringify({
      enable_lazy_initialization: false,
      enable_delayed_initialization: true,
      initialization_num_threads: 1
    })
  );
}


function createSession(instance, targetMask) {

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

  console.log('sessionParams:', sessionParams);

  return instance.CreateSession(
    SIGNATURE,
    sessionParams
  );
}

function getTextFields(result) {
  const fields = [];
  let targetType = '';

  for (let i = 0; i < result.TargetsCount(); ++i) {
    const target = result.TargetByIndex(i);
    const targetDescription =
      JSON.parse(target.Description());

    targetType =
      targetDescription.specific_type_display_name ||
      targetDescription.specific_type ||
      '';

    for (
      let it = target.ItemsBegin('string');
      !it.IsEqualTo(target.ItemsEnd('string'));
      it.Step()
    ) {
      const description =
        JSON.parse(it.Item().Description());

      fields.push({
        name: description.name,
        value: description.value,
        accepted: description.accepted,
        attributes: description.attributes || {},
        geometry: description.field_geometry || null
      });
    }
  }

  return {
    targetType,
    fields
  };
}

function getImageFields(result) {
  const fields = [];

  for (let i = 0; i < result.TargetsCount(); ++i) {
    const target = result.TargetByIndex(i);

    for (
      let it = target.ItemsBegin('image');
      !it.IsEqualTo(target.ItemsEnd('image'));
      it.Step()
    ) {
      const item = it.Item();
      const image = item.Image();

      fields.push({
        name: item.Name(),
        width: image.Width(),
        height: image.Height(),
        base64: image.ExportBase64JPEG()
      });
    }
  }

  return fields;
}

function getQuads(result) {
  const quads = [];

  for (let i = 0; i < result.TargetsCount(); ++i) {
    const target = result.TargetByIndex(i);

    for (let it = target.ItemsBegin('string'); !it.IsEqualTo(target.ItemsEnd('string')); it.Step()) {
      const description = JSON.parse(it.Item().Description());

      const quad = description.field_geometry?.quad;

      if (quad)
        quads.push(quad);
    }
  }

  return quads;
}

function printResult(result) {
  for (let i = 0; i < result.TargetsCount(); ++i) {
    const target = result.TargetByIndex(i);

    console.log('\nTarget:', target.Description());

    console.log('\nText fields:');

    for (let it = target.ItemsBegin('string'); !it.IsEqualTo(target.ItemsEnd('string')); it.Step()) {
      const item = it.Item();

      console.log(`\n  ${item.Name()}:`);
      console.log(item.Description());
    }

    console.log('\nImage fields:');

    for (let it = target.ItemsBegin('image'); !it.IsEqualTo(target.ItemsEnd('image')); it.Step()) {
      const item = it.Item();
      const image = item.Image();

      console.log(`  ${item.Name()}: ` + `${image.Width()}x${image.Height()}`);
    }

    const targetDescription = JSON.parse(target.Description());

    console.log('\nIs target final:', targetDescription.final ?? false);
  }

  console.log('\nIs result final:', result.AllTargetsFinal());
}

function recognize(instance, imagePath, targetMask) {
  const session = createSession(instance, targetMask);

  const image = OCRSTUDIOSDK.OCRStudioSDKImage.CreateFromFile(imagePath);

  session.ProcessImage(image);

  const result = session.CurrentResult();

  printResult(result);

  session.Reset();
}

function main() {
  if (process.argv.length !== 5) {
    console.log('Usage: node ocrstudiosdk_node_sample.js ' + '<image_path> <config_path> <target_mask>');

    process.exit(1);
  }

  const imagePath = process.argv[2];
  const configPath = process.argv[3];
  const targetMask = process.argv[4];

  console.log('OCRStudioSDK version:', OCRSTUDIOSDK.OCRStudioSDKInstance.LibraryVersion());

  console.log('imagePath:', imagePath);
  console.log('configPath:', configPath);
  console.log('targetMask:', targetMask);

  const instance =
    createInstance(configPath);

  console.log('instance description:', instance.Description());

  recognize(
    instance,
    imagePath,
    targetMask
  );
}

main();
