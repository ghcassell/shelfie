// Pick which connected devices (USB phones, Wi-Fi phones, emulators) get the release build, build the APK once, install it on each.
// Pass --yes to skip the prompt and install on every ready device.
const { execFileSync } = require('child_process');
const readline = require('readline/promises');
const path = require('path');

const root = path.join(__dirname, '..');
const adb = path.join(process.env.ANDROID_HOME || path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk'), 'platform-tools', 'adb');
const apk = path.join(root, 'android', 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
const shell = process.platform === 'win32';
const out = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', shell }).trim();
const run = (cmd, args, opts) => execFileSync(cmd, args, { stdio: 'inherit', shell, ...opts });

async function main() {
  const all = out(adb, ['devices']).split('\n').slice(1).map((l) => l.trim().split(/\s+/)).filter((p) => p[0]);
  for (const [id, state] of all) if (state !== 'device') console.log(`Skipping ${id} (${state}): accept the debugging prompt on the device / reconnect it.`);
  let devices = all.filter(([, state]) => state === 'device').map(([id]) => ({ id, name: out(adb, ['-s', id, 'shell', 'getprop', 'ro.product.model']) }));
  if (!devices.length) throw new Error('No ready devices (check `adb devices`).');

  if (!process.argv.includes('--yes') && process.stdin.isTTY) {
    devices.forEach((d, i) => console.log(`  ${i + 1}. ${d.name} (${d.id})`));
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question('Enter numbers to skip (e.g. "2 3"), or press Enter to install on all: ');
    rl.close();
    const skip = new Set(answer.split(/[\s,]+/).filter(Boolean).map((n) => Number(n) - 1));
    devices = devices.filter((_, i) => !skip.has(i));
    if (!devices.length) return console.log('Nothing selected.');
  }

  console.log(`Installing on: ${devices.map((d) => d.name).join(', ')}`);
  run(path.join(root, 'android', shell ? 'gradlew.bat' : 'gradlew'), ['assembleRelease'], { cwd: path.join(root, 'android') });
  for (const { id, name } of devices) {
    console.log(`Installing on ${name} (${id})`);
    run(adb, ['-s', id, 'install', '-r', apk]);
  }
}

main().catch((e) => { console.error(e.message); process.exit(1); });
