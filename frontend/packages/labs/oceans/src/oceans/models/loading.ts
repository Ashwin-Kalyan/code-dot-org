import {initFishData} from '../../utils/fishData';
import KNNTrainer from '../../utils/KNNTrainer';
import {AppMode, Modes} from '../constants';
import {getAppMode, $time, finishLoading} from '../helpers';
import I18n from '../i18n';
import {toMode} from '../modeTransition';
import {readProgress, type ActivityProgress} from '../progress';
import {initRenderer} from '../renderer';
import {getState, setState} from '../state';

import {init as initPrediction} from './predict';
import train from './train';

let loadVersion = 0;

/**
 * Initialize the loading model: configure trainer, load images, and transition
 * to the appropriate first mode once assets are ready.
 *
 * @returns Promise resolving when initialization and image loading are complete.
 */
export const init = async (): Promise<void> => {
  const version = ++loadVersion;
  const startTime = $time();

  const state = getState();
  const {progressKey} = state;
  const saved = progressKey ? readProgress(progressKey) : undefined;
  const [appModeBase] = getAppMode(state);

  const appModeBaseStr = appModeBase as string;
  const loadTrashImages = [
    AppMode.FishVTrash as string,
    AppMode.CreaturesVTrash as string,
    AppMode.CreaturesVTrashDemo as string,
  ].includes(appModeBaseStr);
  const loadCreatureImages = [
    AppMode.CreaturesVTrash as string,
    AppMode.CreaturesVTrashDemo as string,
  ].includes(appModeBaseStr);

  if (appModeBase === AppMode.CreaturesVTrashDemo) {
    const trainer = new KNNTrainer(
      (oceanObj: unknown) =>
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (oceanObj as {getTensor: () => unknown}).getTensor() as any,
    );
    setState({trainer, word: I18n.t('fish')});
  }

  setState({loadTrashImages, loadCreatureImages});

  initFishData();
  await initRenderer();

  let mode: number;
  if (appModeBase === 'instructions') {
    mode = Modes.Instructions;
  } else if (
    [AppMode.FishVTrash as string, AppMode.CreaturesVTrash as string].includes(
      appModeBaseStr,
    )
  ) {
    mode = Modes.Training;
  } else if (appModeBase === AppMode.CreaturesVTrashDemo) {
    mode = Modes.Predicting;
  } else {
    mode = Modes.Words;
  }

  finishLoading(startTime, () => {
    if (version !== loadVersion) {
      return;
    }
    if (saved && progressKey) {
      void restore(saved, progressKey, version);
    } else {
      if (progressKey) {
        setState({activitySeed: Math.floor(Math.random() * 2 ** 32)});
      }
      toMode(mode);
    }
  });
};

async function restore(
  saved: ActivityProgress,
  progressKey: string,
  version: number,
) {
  setState({
    progressKey: undefined,
    activitySeed: saved.seed,
    trainingRound: saved.round,
    trainingIndex: saved.index,
    trainingExamples: saved.examples,
    word: saved.word,
    trainingQuestion: saved.question,
    guideDismissals: saved.guideDismissals,
    showRecallFish: saved.showRecallFish,
  });
  if (saved.scene === Modes.Words) {
    toMode(Modes.Words);
  } else {
    train.restore(saved);
    if (saved.scene === Modes.Training) {
      setState({currentMode: Modes.Training});
    } else if (saved.scene === Modes.Pond) {
      await initPrediction(true);
      if (version !== loadVersion) {
        return;
      }
      toMode(Modes.Pond);
    } else {
      toMode(Modes.Predicting);
    }
  }
  setState({progressKey});
}
