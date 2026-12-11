export function workerScheduler(jobs) {
  const startedAt = Date.now();
  const workers = jobs.map(job => ({...job, due: startedAt + (job.startNow ? 0 : job.interval), running:false}));
  let timer;
  let stopped = false;

  function schedule() {
    if (stopped) return;
    clearTimeout(timer);
    const next = Math.min(...workers.filter(worker => !worker.running).map(worker => worker.due));
    if (Number.isFinite(next)) timer = setTimeout(tick, Math.max(0,next-Date.now())).unref();
  }

  function tick() {
    const now = Date.now();
    for (const worker of workers) {
      if (worker.running || worker.due > now) continue;
      worker.running = !worker.allowOverlap;
      if(worker.allowOverlap)worker.due = now+worker.interval;
      setImmediate(async () => {
        const started = Date.now();
        try {
          await worker.run();
        } catch (error) {
          console.error(worker.name + ':', error.message);
        } finally {
          worker.running = false;
          const elapsed = Date.now()-started;
          if(!worker.allowOverlap)worker.due = worker.delayAfterRun ? Date.now()+worker.delayAfterRun(elapsed) : Math.max(Date.now()+1, started+worker.interval);
          schedule();
        }
      }).unref();
    }
    schedule();
  }

  schedule();
  return () => {stopped=true;clearTimeout(timer);};
}
