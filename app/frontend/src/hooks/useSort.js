import { useState } from 'react';

export function useSort() {
  const [sort, setSort] = useState(null);
  const toggle = key => setSort(s => (!s || s.key !== key ? { key, dir: 'asc' } : s.dir === 'asc' ? { key, dir: 'desc' } : null));
  const qs = sort ? `&sort=${encodeURIComponent(sort.key)}&dir=${sort.dir}` : '';
  return [sort, toggle, qs];
}
