import { spawnSync } from 'node:child_process'

function run(command, args, options = {}) {
  return spawnSync(command, args, {
    encoding: 'utf8',
    stdio: options.capture ? 'pipe' : 'inherit',
    shell: false,
    ...options,
  })
}

function requireCommand(command, hint) {
  const result = run(command, ['--version'], { capture: true })
  if (result.status !== 0) {
    console.error(`${command} is required for pnpm test:db.`)
    console.error(hint)
    process.exit(1)
  }
}

function parseEnv(output) {
  const env = {}
  for (const line of output.split('\n')) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/)
    if (!match) continue
    env[match[1]] = match[2].replace(/^"|"$/g, '')
  }
  return env
}

requireCommand('supabase', 'Install the Supabase CLI or load the dev shell that provides it.')
requireCommand('docker', 'Install and start Docker, then run this command again.')

let status = run('supabase', [
  'status',
  '-o',
  'env',
  '--override-name',
  'api.url=SUPABASE_TEST_URL',
  '--override-name',
  'auth.anon_key=SUPABASE_TEST_ANON_KEY',
  '--override-name',
  'auth.service_role_key=SUPABASE_TEST_SERVICE_ROLE_KEY',
], { capture: true })

if (status.status !== 0) {
  const start = run('supabase', ['start'])
  if (start.status !== 0) process.exit(start.status ?? 1)

  status = run('supabase', [
    'status',
    '-o',
    'env',
    '--override-name',
    'api.url=SUPABASE_TEST_URL',
    '--override-name',
    'auth.anon_key=SUPABASE_TEST_ANON_KEY',
    '--override-name',
    'auth.service_role_key=SUPABASE_TEST_SERVICE_ROLE_KEY',
  ], { capture: true })
}

if (status.status !== 0) {
  console.error(status.stderr || status.stdout)
  process.exit(status.status ?? 1)
}

const reset = run('supabase', ['db', 'reset'])
if (reset.status !== 0) process.exit(reset.status ?? 1)

const testEnv = {
  ...process.env,
  ...parseEnv(status.stdout),
}

const tests = run('node', [
  '--test',
  '--experimental-strip-types',
  'tests-db/supabase.test.ts',
], {
  env: testEnv,
})

process.exit(tests.status ?? 1)
