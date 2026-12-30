import {expect, test} from 'playwright/test';

import {FishVTrashPage} from './poms/FishVTrashPage';
import {OceansPage} from './poms/OceansPage';

test.describe('DemoShell mode picker', () => {
  test('renders all five modes', async ({page}) => {
    await page.goto('/?guide=off');
    const labels = [
      'Fish vs Trash',
      'Fish Short',
      'Fish Long',
      'Creatures vs Trash',
      'Creatures Demo',
    ];
    for (const label of labels) {
      await expect(page.getByRole('radio', {name: label})).toBeVisible();
    }
  });

  test('FishVTrash is selected by default', async ({page}) => {
    await page.goto('/?guide=off');
    await expect(
      page.getByRole('radio', {name: 'Fish vs Trash'}),
    ).toBeChecked();
  });

  test('URL param ?mode=short selects Fish Short radio', async ({page}) => {
    await page.goto('/?guide=off&mode=short');
    await expect(page.getByRole('radio', {name: 'Fish Short'})).toBeChecked();
  });

  test('switching to Fish Short mode shows words scene', async ({page}) => {
    await page.goto('/?guide=off');
    await page.getByRole('radio', {name: 'Fish Short'}).click();
    const oceans = new OceansPage(page);
    await oceans.waitForWordsScene();
    await expect(oceans.wordButtons.first()).toBeVisible();
  });

  test('switching to Creatures Demo mode shows predict scene', async ({
    page,
  }) => {
    await page.goto('/?guide=off');
    const oceans = new OceansPage(page);
    // Wait for FishVTrash to fully initialize before switching — ensures the
    // TFJS model load completes so the mode switch triggers a single initAll.
    await oceans.waitForTrainingScene();
    await page.getByRole('radio', {name: 'Creatures Demo'}).click();
    await oceans.waitForPredictScene();
    await expect(oceans.runButton).toBeVisible();
  });

  test('keeps training and theme changes playable through a network outage', async ({
    context,
    page,
  }) => {
    const failedAssets: string[] = [];
    page.on('requestfailed', request => {
      const {pathname} = new URL(request.url());
      if (pathname.startsWith('/src/assets/')) {
        failedAssets.push(pathname);
      }
    });

    const oceans = await FishVTrashPage.load(page);
    await oceans.classifyOne(true);

    await context.setOffline(true);
    await oceans.classifyOne(false);
    await expect(oceans.trainCount).toHaveText('2');

    await page.getByLabel('Theme').selectOption('weeds');
    const weedButton = page.getByRole('button', {name: 'Weed', exact: true});
    await weedButton.click();
    await expect(oceans.trainCount).toHaveText('1');

    await context.setOffline(false);
    await expect(oceans.trainCount).toHaveText('1');
    await page.getByRole('button', {name: 'Not Weed', exact: true}).click();
    await expect(oceans.trainCount).toHaveText('2');
    await page.getByLabel('Theme').selectOption('oceans');
    await expect(oceans.yesButton).toBeVisible();
    await expect(oceans.trainCount).toHaveText('2');
    expect(failedAssets).toEqual([]);
  });

  test('restores student training and artwork after an offline reload', async ({
    context,
    page,
  }) => {
    await page.goto('/?guide=off&theme=weeds');
    const count = page.locator('#uitest-train-count');
    const classify = (label: string) =>
      page.getByRole('button', {name: label, exact: true}).click();
    const background = page.locator('#background-canvas');
    const readBackground = () =>
      background.evaluate(canvas => (canvas as HTMLCanvasElement).toDataURL());

    await classify('Weed');
    await expect(count).toHaveText('1');
    await expect
      .poll(() =>
        page.evaluate(() => Boolean(navigator.serviceWorker.controller)),
      )
      .toBe(true);
    await expect
      .poll(() =>
        background.evaluate(
          canvas =>
            (canvas as HTMLCanvasElement)
              .getContext('2d')!
              .getImageData(512, 288, 1, 1).data[3],
        ),
      )
      .toBe(255);
    const artwork = await readBackground();
    await context.setOffline(true);
    await classify('Not Weed');
    await expect(count).toHaveText('2');

    const reload = await page.reload();
    expect(reload?.fromServiceWorker()).toBe(true);
    await expect(page.getByLabel('Theme')).toHaveValue('weeds');
    await expect(count).toHaveText('2');
    await expect.poll(readBackground).toBe(artwork);
    await classify('Weed');
    await expect(count).toHaveText('3');

    await page.getByRole('button', {name: 'Continue', exact: true}).click();
    await page.locator('#uitest-run-btn').click();
    await page.locator('#uitest-continue-btn').click();
    const pond = page.getByRole('button', {name: 'Fish pond'});
    await expect(pond).toBeVisible();
    await page.reload();
    await expect(pond).toBeVisible();

    await context.setOffline(false);
    await page.getByRole('button', {name: 'Train more'}).click();
    await expect(count).toHaveText('3');
    await classify('Not Weed');
    await expect(count).toHaveText('4');
  });
});
