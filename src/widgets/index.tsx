import {
  declareIndexPlugin,
  ReactRNPlugin,
} from '@remnote/plugin-sdk';

const ENDPOINT =
  'https://remnote-widget-sync.lilivu1494.workers.dev/stats';

const SYNC_INTERVAL = 120000;

let timer: ReturnType<typeof setInterval> | undefined;
let running = false;

function timestamp(value: unknown): number {
  if (value === undefined || value === null) {
    return NaN;
  }

  if (typeof value === 'number') {
    return value < 1e12 ? value * 1000 : value;
  }

  return new Date(value as string).getTime();
}

function localDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

async function sync(plugin: ReactRNPlugin) {
  if (running) return;
  running = true;

  try {
    const token = await plugin.settings.getSetting<string>(
      'sync-token'
    );

    if (!token || !token.trim()) return;

    const now = new Date();

    const start = new Date(now);
    start.setHours(0, 0, 0, 0);

    const end = new Date(start);
    end.setDate(end.getDate() + 1);

    const cards = await plugin.card.getAll();

    if (!Array.isArray(cards)) {
      throw new Error('Unable to retrieve cards');
    }

    let due = 0;
    let reviewed = 0;
    let uniqueReviewed = 0;
    let unscheduled = 0;

    for (const card of cards) {
      const history = card.repetitionHistory || [];
      const next = timestamp(card.nextRepetitionTime);

      if (Number.isFinite(next) && next <= now.getTime()) {
        due++;
      }

      if (!Number.isFinite(next)) {
        unscheduled++;
      }

      let reviewedThisCard = false;

      for (const review of history) {
        const date = timestamp(review.date);

        if (
          date >= start.getTime() &&
          date <= now.getTime() &&
          !review.isCram
        ) {
          reviewed++;
          reviewedThisCard = true;
        }
      }

      if (reviewedThisCard) {
        uniqueReviewed++;
      }
    }

    const response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + token.trim(),
      },
      body: JSON.stringify({
        due,
        reviewed: uniqueReviewed,
        date: localDate(now),
      }),
    });

    if (!response.ok) {
      throw new Error('HTTP ' + response.status);
    }

    const result = await response.json();

    console.log('[Widget Sync] SUCCESS', {
      totalCards: cards.length,
      due,
      reviewed,
      uniqueReviewed,
      unscheduled,
      server: result,
    });

  } catch (error) {
    console.error('[Widget Sync] ERROR', error);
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

  if (timer !== undefined) {
    clearInterval(timer);
  }

  timer = setInterval(() => {
    void sync(plugin);
  }, SYNC_INTERVAL);

  void sync(plugin);
}

async function onDeactivate() {
  if (timer !== undefined) {
    clearInterval(timer);
    timer = undefined;
  }
}

declareIndexPlugin(onActivate, onDeactivate);
