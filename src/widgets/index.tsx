import {
  declareIndexPlugin,
  ReactRNPlugin,
} from '@remnote/plugin-sdk';

const ENDPOINT =
  'https://remnote-widget-sync.lilivu1494.workers.dev/stats';

let timer: ReturnType<typeof setInterval> | undefined;
let running = false;

async function sync(plugin: ReactRNPlugin) {
  if (running) return;
  running = true;

  try {
    const token = await plugin.settings.getSetting<string>(
      'sync-token'
    );

    if (!token || !token.trim()) return;

    const response = await fetch(ENDPOINT, {
      method: 'GET',
      headers: {
        Authorization: 'Bearer ' + token.trim(),
      },
    });

    if (response.status !== 200 &&
        response.status !== 404) {
      throw new Error('HTTP ' + response.status);
    }

    console.log('[Widget Sync] Connected');

    console.log(
      '[Widget Sync] Card API:',
      typeof (plugin.card as any).getAll
    );

    console.log(
      '[Widget Sync] Queue API:',
      typeof (plugin as any).queue?.getNumRemainingCards
    );

  } catch (error) {
    console.error('[Widget Sync]', error);
  } finally {
    running = false;
  }
}

async function onActivate(plugin: ReactRNPlugin) {
  await plugin.settings.registerStringSetting({
    id: 'sync-token',
    title: 'Cloudflare Sync Token',
    description: 'Private authentication token for Widget Sync.',
    defaultValue: '',
  });

  timer = setInterval(() => {
    void sync(plugin);
  }, 60000);

  void sync(plugin);
}

async function onDeactivate(plugin: ReactRNPlugin) {
  if (timer !== undefined) {
    clearInterval(timer);
    timer = undefined;
  }
}

declareIndexPlugin(onActivate, onDeactivate);
