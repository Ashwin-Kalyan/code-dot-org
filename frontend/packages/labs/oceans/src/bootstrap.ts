import {isFreezeActive} from './oceans/testHooks';

async function enableOfflineReload() {
  if (
    isFreezeActive() ||
    !('serviceWorker' in navigator) ||
    navigator.serviceWorker.controller
  ) {
    return;
  }

  const worker = navigator.serviceWorker;
  await worker.register('/oceans-offline.js');
  if (!worker.controller) {
    await new Promise<void>(resolve => {
      const finish = () => {
        clearTimeout(timeout);
        worker.removeEventListener('controllerchange', finish);
        resolve();
      };
      const timeout = setTimeout(finish, 2000);
      worker.addEventListener('controllerchange', finish);
    });
  }
}

void enableOfflineReload()
  .catch(() => undefined)
  .then(() => import('./main'))
  .then(({mountOceans}) => mountOceans());
