const { lstat, rename, writeFile } = require('node:fs/promises');
const { spawn } = require('node:child_process');
const { join, dirname, basename } = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

const stage = dirname(__dirname);
const [folder, parent] = process.argv.slice(2);
const rollback = join(stage, 'previous');
const next = join(stage, 'unpack', 'HZ-Life-OS');

function running(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    if (error.code === 'ESRCH') return false;
    throw error;
  }
}

async function launch(receipt) {
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(join(folder, 'HZ Life OS.exe'), receipt ? ['--hz-update-receipt=' + basename(stage)] : [], {
    detached: true, stdio: 'ignore', windowsHide: true, cwd: folder, env,
  });
  await new Promise((resolve, reject) => { child.once('spawn', resolve); child.once('error', reject); });
  child.unref();
  return child;
}

async function swap() {
  if (dirname(stage) !== dirname(folder) || !/^\.hz-life-os-update-[\w]{6}$/.test(basename(stage)) ||
      !Number.isSafeInteger(Number(parent)) || Number(parent) <= 1) throw new Error('Invalid update directories');
  for (let i = 0; i < 60 && running(Number(parent)); i++) await delay(500);
  if (running(Number(parent))) throw new Error('Original app is still running');
  await rename(folder, rollback);
  try {
    await rename(next, folder);
  } catch (error) {
    await rename(rollback, folder);
    await launch(true);
    return;
  }

  let child;
  try {
    child = await launch(true);
    for (let i = 0; i < 60; i++) {
      if (await lstat(join(stage, 'ready')).catch(error => { if (error.code !== 'ENOENT') throw error; })) return;
      if (!running(child.pid)) break;
      await delay(500);
    }
    // An app still opening may have slow disk access. Keep the rollback on disk until it acknowledges.
    if (running(child.pid)) return;
  } catch {
    if (child?.pid && running(child.pid)) return;
  }
  await rename(folder, next);
  await rename(rollback, folder);
  await launch(true);
}

swap().then(() => writeFile(join(stage, 'finished'), 'finished', { flag: 'wx' })).catch(async () => {
  // A failed launch can leave the previous directory here for recovery.
  await writeFile(join(stage, 'error'), 'Swap failed', { flag: 'wx' }).catch(() => {});
});
