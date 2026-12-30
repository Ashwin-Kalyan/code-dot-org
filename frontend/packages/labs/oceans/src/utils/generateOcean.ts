import _ from 'lodash';

import {filterFishComponents, generateColorPalette} from '../oceans/helpers';
import {
  FishOceanObject,
  OceanObject,
  SeaCreatureOceanObject,
  ThemedYesOceanObject,
  TrashOceanObject,
  themeHasYesImages,
} from '../oceans/OceanObject';
import {getState} from '../oceans/state';
import {activeThemeParts, ThemedPartsOceanObject} from '../oceans/themeParts';

import {fishData} from './fishData';

export function shuffleWith<T>(items: T[], random?: () => number): T[] {
  if (!random) {
    return _.shuffle(items);
  }
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

/**
 * Generate a set of OceanObjects of size numFish.
 *
 * Ensures an even distribution of bodies, eyes, mouths, and color palettes
 * across the generated FishOceanObjects. When loadTrashImages or
 * loadCreatureImages is true the set will also include TrashOceanObjects
 * and/or SeaCreatureOceanObjects.
 *
 * @param numFish - Total number of objects to generate.
 * @param idStart - Numeric ID to assign to the first generated object.
 * @param loadFish - When true, FishOceanObjects are included in the pool.
 * @param loadTrashImages - Override state.loadTrashImages when defined.
 * @param loadCreatureImages - Override state.loadCreatureImages when defined.
 * @returns Array of newly randomized OceanObject instances.
 */
export const generateOcean = (
  numFish: number,
  idStart = 0,
  loadFish = true,
  loadTrashImages?: boolean,
  loadCreatureImages?: boolean,
  random?: () => number,
): OceanObject[] => {
  const state = getState();
  const ocean: OceanObject[] = [];
  const shuffle = <T>(items: T[]) => shuffleWith(items, random);
  const possibleObjects: Array<
    new (id: number, ...args: unknown[]) => OceanObject
  > = [];
  const themeParts = activeThemeParts();
  if (loadFish && themeParts) {
    // Fish Short / Long in a theme with parts: items built from theme parts.
    possibleObjects.push(
      ThemedPartsOceanObject as unknown as new (
        id: number,
        ...args: unknown[]
      ) => OceanObject,
    );
  } else if (loadFish) {
    // A theme with its own "yes" images (e.g. birds) uses those instead of
    // fish assembled from parts.
    possibleObjects.push(
      (themeHasYesImages()
        ? ThemedYesOceanObject
        : FishOceanObject) as unknown as new (
        id: number,
        ...args: unknown[]
      ) => OceanObject,
    );
  }
  if (
    (loadTrashImages !== undefined && loadTrashImages) ||
    (loadTrashImages === undefined && state.loadTrashImages)
  ) {
    possibleObjects.push(
      TrashOceanObject as unknown as new (
        id: number,
        ...args: unknown[]
      ) => OceanObject,
    );
  }
  if (
    (loadCreatureImages !== undefined && loadCreatureImages) ||
    (loadCreatureImages === undefined && state.loadCreatureImages)
  ) {
    possibleObjects.push(
      SeaCreatureOceanObject as unknown as new (
        id: number,
        ...args: unknown[]
      ) => OceanObject,
    );
  }

  const possibleFishComponents = filterFishComponents(
    fishData as unknown as Record<
      string,
      Record<string, {exclusions?: string[]}>
    >,
    getState().appMode,
  );
  let bodies = shuffle(Object.values(possibleFishComponents.bodies));
  let eyes = shuffle(Object.values(possibleFishComponents.eyes));
  let mouths = shuffle(Object.values(possibleFishComponents.mouths));
  let colors = shuffle(Object.values(possibleFishComponents.colors)) as Array<{
    rgb: number[];
    knnData: number[];
    fieldInfos: unknown[];
  }>;

  for (let i = idStart; i < numFish + idStart; ++i) {
    const object = new possibleObjects[i % possibleObjects.length](
      i,
      themeParts ?? possibleFishComponents,
    );
    if (object instanceof ThemedPartsOceanObject) {
      object.setPrimaryColor(i, random);
    }
    if (object instanceof FishOceanObject) {
      // For each of these components, use the next variation on the list.
      // Reshuffle the list if we've reached the end to avoid any regularity.
      object.body = bodies[i % bodies.length];
      object.eye = eyes[i % eyes.length];
      object.mouth = mouths[i % mouths.length];
      const bodyIdx = i % colors.length;
      object.colorPalette = generateColorPalette(colors, bodyIdx, random);
    }

    if (i % bodies.length === bodies.length - 1) {
      bodies = shuffle(bodies);
    }
    if (i % eyes.length === eyes.length - 1) {
      eyes = shuffle(eyes);
    }
    if (i % mouths.length === mouths.length - 1) {
      mouths = shuffle(mouths);
    }
    if (i % colors.length === colors.length - 1) {
      colors = shuffle(colors);
    }

    object.randomize(random);
    ocean.push(object);
  }
  return shuffle(ocean);
};

/**
 * Run predictions on any un-evaluated objects in the ocean array.
 *
 * @param ocean - Array of OceanObjects to evaluate.
 * @param trainer - Trainer instance with a predict method.
 * @returns The same array, with results attached to each object.
 */
export const filterOcean = async (
  ocean: OceanObject[],
  trainer: {predict: (fish: OceanObject) => Promise<unknown>},
): Promise<OceanObject[]> => {
  const predictionPromises: Promise<void>[] = [];
  ocean.forEach(fish => {
    if (!fish.getResult()) {
      predictionPromises.push(
        trainer.predict(fish).then(res => {
          fish.setResult(res);
        }),
      );
    }
  });
  await Promise.all(predictionPromises);
  return ocean;
};
