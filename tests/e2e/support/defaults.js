// Стандартные поля берём из самого расширения, а не переписываем в тесты:
// добавится поле — тесты узнают о нём сами.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './build-extension.js';

const context = vm.createContext({});
vm.runInContext(readFileSync(path.join(ROOT, 'defaults.js'), 'utf8'), context);

/** @type {{label: string, value: string, keywords: string}[]} */
export const DEFAULT_FIELDS = JSON.parse(vm.runInContext('JSON.stringify(DEFAULT_FIELDS)', context));
export const DEFAULT_LABELS = DEFAULT_FIELDS.map((field) => field.label);
