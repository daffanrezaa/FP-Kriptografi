import { seed } from '../src/server/seed';

seed({ demo: process.argv.includes('--demo') });
console.log('seed done', process.argv.includes('--demo') ? '(with demo data)' : '');
