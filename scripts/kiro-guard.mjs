// Run by the Kiro "PreToolUse" hook (.kiro/hooks/guard-shell.json) before every shell command the agent runs.
// Kiro sends the event as JSON on STDIN. Exit code 2 blocks the command and shows STDERR to the agent.
// It blocks the commands that destroy work that is hard to get back; everything else passes.
//
//   echo '{"tool_input":{"command":"git reset --hard"}}' | node scripts/kiro-guard.mjs     -> exit 2
import { readFileSync } from 'node:fs';

const RULES = [
  [/\bgit\s+reset\s+--hard\b/i, 'git reset --hard throws away uncommitted work. Use git stash, or ask the user.'],
  [/\bgit\s+push\b[^|;&]*\s(--force\b|-f\b)(?!-with-lease)/i, 'Force pushes rewrite shared history. Ask the user first.'],
  [/\bgit\s+clean\b[^|;&]*\s-[a-z]*[fd]/i, 'git clean deletes untracked files for good. Ask the user first.'],
  [/\bgit\s+checkout\s+(--\s+)?\.(\s|$)/i, 'git checkout . discards every uncommitted change. Ask the user first.'],
  [/\bgit\s+branch\s+-D\b/i, 'git branch -D deletes a branch even if it is unmerged. Ask the user first.'],
  [/\brm\s+(-[a-z]*r[a-z]*f|-[a-z]*f[a-z]*r|--recursive\s+--force|--force\s+--recursive)\b/i, 'Recursive force delete. Name the exact files, or ask the user.'],
  [/\bRemove-Item\b(?=[^|;&]*-Recurse)(?=[^|;&]*-Force)/i, 'Recursive force delete (Remove-Item -Recurse -Force). Name the exact files, or ask the user.'],
  [/\b(rd|rmdir)\s+\/s\b/i, 'Recursive directory delete. Name the exact files, or ask the user.'],
  [/\bnpm\s+publish\b/i, 'Publishing is not something the agent should do on its own. Ask the user.'],
];

let input = '';
try {
  input = readFileSync(0, 'utf8');
} catch {
  process.exit(0);
}

let command = input;
try {
  const event = JSON.parse(input);
  const toolInput = event.tool_input ?? {};
  command = typeof toolInput.command === 'string' ? toolInput.command : JSON.stringify(toolInput);
} catch {
  // Not JSON: check the raw text.
}

for (const [pattern, message] of RULES) {
  if (pattern.test(command)) {
    console.error(`Blocked by the project's guard hook: ${message}`);
    process.exit(2);
  }
}
process.exit(0);
