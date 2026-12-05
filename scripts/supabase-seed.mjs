import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const repositoryRoot = fileURLToPath(new URL('../', import.meta.url));
const supabaseCliPath = path.join(
  repositoryRoot,
  'node_modules',
  'supabase',
  'dist',
  'supabase.js'
);
const seedFiles = [
  'supabase/seeds/001_users.sql',
  'supabase/seeds/002_inbox_projects.sql',
  'supabase/seeds/002_task_statuses.sql',
  'supabase/seeds/003_password_reset_tokens.sql',
  'supabase/seeds/004_projects.sql',
  'supabase/seeds/005_tasks.sql',
  'supabase/seeds/006_filtering.sql',
  'supabase/seeds/007_priority_labels.sql',
  'supabase/seeds/008_user_settings.sql',
  'supabase/seeds/009_archiving.sql',
  'supabase/seeds/010_search.sql',
  'supabase/seeds/011_task_positions.sql',
  'supabase/seeds/012_streaks.sql',
  'supabase/seeds/013_timeline.sql',
  'supabase/seeds/014_board_status.sql',
  'supabase/seeds/015_hp_pet.sql',
  'supabase/seeds/016_recent_feature_samples.sql',
  'supabase/seeds/017_streak_points.sql',
];
const verificationFile = 'supabase/verify_seeds.sql';

function runSupabase(args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [supabaseCliPath, ...args], {
      cwd: repositoryRoot,
      env: {
        ...process.env,
        SUPABASE_DISABLE_UPDATE_CHECK: '1',
      },
      stdio: ['inherit', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    child.once('error', (error) =>
      resolve({ code: 1, error: error.message, stdout, stderr })
    );
    child.once('close', (code) => resolve({ code: code ?? 1, stdout, stderr }));
  });
}

function oneLine(value) {
  return value.replace(/\s+/g, ' ').trim();
}

async function main() {
  if (!existsSync(supabaseCliPath)) {
    console.error(
      'Supabase CLI is not installed. Run npm install before using this task.'
    );
    process.exitCode = 1;
    return;
  }

  const target = process.argv.includes('--local') ? '--local' : '--linked';
  let hasErrors = false;
  for (const file of seedFiles) {
    const result = await runSupabase([
      '--output-format',
      'json',
      'db',
      'query',
      target,
      '--file',
      path.join(repositoryRoot, file),
    ]);

    if (result.code === 0) {
      console.log(`${path.basename(file)}: SUCCEEDED`);
    } else {
      const fileError =
        result.error ||
        oneLine(`${result.stdout}\n${result.stderr}`) ||
        `Supabase CLI exited with code ${result.code}`;
      console.log(`${path.basename(file)}: ERROR - ${oneLine(fileError)}`);
      hasErrors = true;
      console.error(
        `Stopping before dependent seed files after ${path.basename(file)} failed.`
      );
      break;
    }
  }

  if (!hasErrors) {
    const result = await runSupabase([
      '--output-format',
      'json',
      'db',
      'query',
      target,
      '--file',
      path.join(repositoryRoot, verificationFile),
    ]);

    if (result.code === 0) {
      console.log(`${path.basename(verificationFile)}: PASS`);
    } else {
      const fileError =
        result.error ||
        oneLine(`${result.stdout}\n${result.stderr}`) ||
        `Supabase CLI exited with code ${result.code}`;
      console.log(
        `${path.basename(verificationFile)}: FAIL - ${oneLine(fileError)}`
      );
      hasErrors = true;
    }
  } else {
    console.log(`${path.basename(verificationFile)}: SKIPPED - seed failed`);
  }

  if (hasErrors) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(`Supabase seed task failed: ${error.message}`);
  process.exitCode = 1;
});
