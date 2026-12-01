import fs from 'node:fs';
const file = process.argv[2];
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
console.log('TOP', Object.keys(data));
for (const key of ['layouts','outline','headings','text','fonts','colors','assets']) {
  if (data[key] !== undefined) {
    const value = data[key];
    console.log(`\n## ${key}`);
    console.log(JSON.stringify(value, null, 2).slice(0, 8000));
  }
}
