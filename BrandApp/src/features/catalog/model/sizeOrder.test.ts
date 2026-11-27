import { compareSizes } from './sizeOrder';

it('orders letter sizes, then numeric sizes, then unknown codes', () => {
  expect(['XL', '32', 'Free Size', 'S', '28', 'Custom', 'XXL', 'M'].sort(compareSizes)).toEqual([
    'S',
    'M',
    'XL',
    'XXL',
    'Free Size',
    '28',
    '32',
    'Custom',
  ]);
});
