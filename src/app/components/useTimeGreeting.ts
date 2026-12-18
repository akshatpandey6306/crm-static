'use client';

import { useEffect, useState } from 'react';

export function timeGreeting(date: Date) {
  const hour = date.getHours();
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

export function useTimeGreeting() {
  const [greeting, setGreeting] = useState(() => timeGreeting(new Date()));

  useEffect(() => {
    const updateGreeting = () => setGreeting(timeGreeting(new Date()));
    const interval = window.setInterval(updateGreeting, 60_000);
    window.addEventListener('focus', updateGreeting);
    document.addEventListener('visibilitychange', updateGreeting);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', updateGreeting);
      document.removeEventListener('visibilitychange', updateGreeting);
    };
  }, []);

  return greeting;
}
