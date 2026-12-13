// Usage: npm run key:new -- <projectKey> <agent|consumer> [r|w|rw] [label]
// Prints a new raw API key (give it to the caller, shown once) and the line to
// add to the API_KEYS environment variable in the hosting UI.
import { generateKey, hashKey, MAX_KEY_NAME_LENGTH, PROJECT_KEY_PATTERN } from '../auth/keys';

const [projectKey, kind, perms = 'rw', ...label] = process.argv.slice(2);
if (!projectKey || !PROJECT_KEY_PATTERN.test(projectKey) || (kind !== 'agent' && kind !== 'consumer') || !['r', 'w', 'rw'].includes(perms)) {
  console.error('Usage: npm run key:new -- <projectKey> <agent|consumer> [r|w|rw] [label]');
  process.exit(1);
}

// API_KEYS is split on commas and newlines, and api_keys.name holds 255 characters.
const name = label.join(' ');
if (/[,\r\n]/.test(name) || name.length > MAX_KEY_NAME_LENGTH) {
  console.error(`The label can't contain commas or newlines, and must be at most ${MAX_KEY_NAME_LENGTH} characters.`);
  process.exit(1);
}

const raw = generateKey();
const line = [projectKey, kind, perms, hashKey(raw), ...(name ? [name] : [])].join(':');
console.log(`\nAPI key (store it now, it is not saved anywhere):\n  ${raw}\n`);
console.log(`Add this to API_KEYS (comma-separated with any existing entries):\n  ${line}\n`);
