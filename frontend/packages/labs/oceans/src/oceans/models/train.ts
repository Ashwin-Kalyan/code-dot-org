import type {Tensor} from '@tensorflow/tfjs';

import {generateOcean} from '../../utils/generateOcean';
import KNNTrainer from '../../utils/KNNTrainer';
import SVMTrainer from '../../utils/SVMTrainer';
import {ClassType, AppMode} from '../constants';
import I18n from '../i18n';
import type {OceanObject} from '../OceanObject';
import {activityRandom, type ActivityProgress} from '../progress';
import {setState, getState} from '../state';

const batchSize = 100;

function getTrainer(): KNNTrainer | SVMTrainer {
  const {trainer, appMode} = getState();
  if (trainer) {
    return trainer;
  }
  if (appMode === AppMode.FishShort || appMode === AppMode.FishLong) {
    return new SVMTrainer(fish => (fish as OceanObject).getKnnData()!);
  }
  return new KNNTrainer(fish => (fish as OceanObject).getTensor() as Tensor);
}

function generateBatch(round: number, start = 0) {
  return generateOcean(
    batchSize,
    start,
    true,
    undefined,
    undefined,
    activityRandom(getState().activitySeed, round, start),
  );
}

const init = (): void => {
  const state = getState();
  if (state.appMode === AppMode.FishVTrash) {
    setState({word: I18n.t('fish'), trainingQuestion: I18n.t('isThisAFish')});
  }
  if (state.appMode === AppMode.CreaturesVTrash) {
    setState({
      word: I18n.t('waterCreature'),
      trainingQuestion: I18n.t('doesThisBelongInWater'),
    });
  }

  const trainingRound = state.trainingRound + 1;
  setState({
    fishData: generateBatch(trainingRound),
    trainingRound,
    trainingIndex: 0,
    trainer: getTrainer(),
    isRunning: true,
  });
};

function restore(saved: ActivityProgress): void {
  const trainer = getTrainer();
  const batches = new Map<string, OceanObject[]>();
  const getBatch = (round: number, start: number) => {
    const key = `${round}/${start}`;
    let batch = batches.get(key);
    if (!batch) {
      batch = generateBatch(round, start);
      batches.set(key, batch);
    }
    return batch;
  };

  let yesCount = 0;
  for (const {round, index, label} of saved.examples) {
    const start = index - (index % batchSize);
    trainer.addTrainingExample(getBatch(round, start)[index - start], label);
    if (label === ClassType.Like) {
      yesCount++;
    }
  }

  const fishData: OceanObject[] = [];
  for (let start = 0; start <= saved.index; start += batchSize) {
    fishData.push(...getBatch(saved.round, start));
  }
  setState({
    trainer,
    fishData,
    yesCount,
    noCount: saved.examples.length - yesCount,
  });
}

const onClassifyFish = (doesLike: boolean): boolean => {
  const state = getState();
  if (state.isRunning) {
    return false;
  }

  const label = doesLike ? ClassType.Like : ClassType.Dislike;
  state.trainer!.addTrainingExample(state.fishData[state.trainingIndex], label);

  let fishData = [...state.fishData];
  if (state.trainingIndex > state.fishData.length - 5) {
    fishData = fishData.concat(
      generateBatch(state.trainingRound, fishData.length),
    );
  }

  setState({
    yesCount: state.yesCount + Number(doesLike),
    noCount: state.noCount + Number(!doesLike),
    trainingIndex: state.trainingIndex + 1,
    trainingExamples:
      state.activitySeed === null
        ? state.trainingExamples
        : [
            ...state.trainingExamples,
            {round: state.trainingRound, index: state.trainingIndex, label},
          ],
    fishData,
    isRunning: true,
  });
  return true;
};

export default {init, onClassifyFish, restore};
