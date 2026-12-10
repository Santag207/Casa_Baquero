import { useEffect, useState } from 'react';
import { soyAdmin } from '../lib/api';

export function useEsAdmin() {
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    soyAdmin().then(setAdmin).catch(() => setAdmin(false));
  }, []);
  return admin;
}
