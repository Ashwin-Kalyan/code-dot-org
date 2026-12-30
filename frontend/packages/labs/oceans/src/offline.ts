import type {io} from '@tensorflow/tfjs';

import {mountOceans} from './main';
import modelWeights from './oceans/group1-shard1of1.bin?url&inline';
import model from './oceans/model.json';
import {useEmbeddedModel} from './oceans/OceanObject';

const {weightsManifest, ...graph} = model;

useEmbeddedModel({
  async load() {
    return {
      ...graph,
      weightSpecs: weightsManifest.flatMap(
        group => group.weights,
      ) as io.WeightsManifestEntry[],
      weightData: await (await fetch(modelWeights)).arrayBuffer(),
    };
  },
});

mountOceans();
